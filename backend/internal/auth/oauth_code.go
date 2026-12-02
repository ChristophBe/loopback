package auth

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/ChristophBe/loopback/backend/ent"
)

// oauthCodeTTL is the lifetime of the one-time code of an OAuth sign-in.
const oauthCodeTTL = 60 * time.Second

// oauthCodeClaims is the payload of a one-time code. Like the magic-link
// token it is stateless: signed with the JWT secret, so no storage is needed
// before the exchange.
type oauthCodeClaims struct {
	UserID  int    `json:"u"`
	Nonce   string `json:"n"`
	Expires int64  `json:"x"`
}

// signOAuthCode returns a one-time code that signs the user in once within
// oauthCodeTTL.
func (s *Service) signOAuthCode(userID int) (string, error) {
	nonce, err := randomString(16)
	if err != nil {
		return "", err
	}
	payload, err := json.Marshal(oauthCodeClaims{UserID: userID, Nonce: nonce, Expires: s.now().Add(oauthCodeTTL).Unix()})
	if err != nil {
		return "", fmt.Errorf("encode oauth code: %w", err)
	}
	p := base64.RawURLEncoding.EncodeToString(payload)
	return p + "." + base64.RawURLEncoding.EncodeToString(s.oauthCodeMAC(p)), nil
}

func (s *Service) parseOAuthCode(code string) (oauthCodeClaims, error) {
	p, sig, ok := strings.Cut(code, ".")
	if !ok {
		return oauthCodeClaims{}, ErrInvalidToken
	}
	got, err := base64.RawURLEncoding.DecodeString(sig)
	if err != nil || !hmac.Equal(got, s.oauthCodeMAC(p)) {
		return oauthCodeClaims{}, ErrInvalidToken
	}
	payload, err := base64.RawURLEncoding.DecodeString(p)
	if err != nil {
		return oauthCodeClaims{}, ErrInvalidToken
	}
	var c oauthCodeClaims
	if err := json.Unmarshal(payload, &c); err != nil || c.UserID == 0 || c.Nonce == "" {
		return oauthCodeClaims{}, ErrInvalidToken
	}
	if !s.now().Before(time.Unix(c.Expires, 0)) {
		return oauthCodeClaims{}, ErrInvalidToken
	}
	return c, nil
}

// oauthCodeMAC signs with a purpose-bound key so that a code cannot be
// mistaken for a state or a magic-link token.
func (s *Service) oauthCodeMAC(payload string) []byte {
	h := hmac.New(sha256.New, s.cfg.Secret)
	h.Write([]byte("loopback/oauth-code/v1."))
	h.Write([]byte(payload))
	return h.Sum(nil)
}

// ExchangeOAuthCode trades the one-time code of FinishOAuth for a token pair.
// A used, expired, forged or unknown code yields ErrInvalidToken. A used code
// is remembered as a revoked session whose unique token_hash is derived from
// the nonce, like the magic link, so the code works once.
func (s *Service) ExchangeOAuthCode(ctx context.Context, code string) (Tokens, error) {
	claims, err := s.parseOAuthCode(code)
	if err != nil {
		return Tokens{}, err
	}
	tx, err := s.db.Tx(ctx)
	if err != nil {
		return Tokens{}, fmt.Errorf("begin oauth code exchange: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	err = tx.Session.Create().
		SetUserID(claims.UserID).
		SetTokenHash(hashToken("oauth-code:" + claims.Nonce)).
		SetExpiresAt(time.Unix(claims.Expires, 0)).
		SetRevoked(true).
		Exec(ctx)
	if ent.IsConstraintError(err) {
		return Tokens{}, ErrInvalidToken
	}
	if err != nil {
		return Tokens{}, fmt.Errorf("consume oauth code: %w", err)
	}
	tokens, err := s.issue(ctx, tx.Client(), claims.UserID, nil)
	if err != nil {
		return Tokens{}, err
	}
	if err := tx.Commit(); err != nil {
		return Tokens{}, fmt.Errorf("commit oauth code exchange: %w", err)
	}
	return tokens, nil
}
