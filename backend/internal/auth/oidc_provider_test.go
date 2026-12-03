package auth_test

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"math/big"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"github.com/ChristophBe/loopback/backend/internal/auth"
)

// fakeOIDC is an in-process OpenID Connect provider with discovery, a JWKS
// and a token endpoint that signs ID tokens with RS256.
type fakeOIDC struct {
	*httptest.Server
	key    *rsa.PrivateKey
	claims map[string]any
}

func newFakeOIDC(t *testing.T) *fakeOIDC {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	f := &fakeOIDC{key: key}
	mux := http.NewServeMux()
	f.Server = httptest.NewServer(mux)
	t.Cleanup(f.Close)
	enc := base64.RawURLEncoding.EncodeToString
	mux.HandleFunc("/.well-known/openid-configuration", func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"issuer":                 f.URL,
			"authorization_endpoint": f.URL + "/auth",
			"token_endpoint":         f.URL + "/token",
			"jwks_uri":               f.URL + "/keys",
		})
	})
	mux.HandleFunc("/keys", func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{"keys": []map[string]string{{
			"kty": "RSA", "alg": "RS256", "use": "sig", "kid": "k1",
			"n": enc(key.N.Bytes()), "e": enc(big.NewInt(int64(key.E)).Bytes()),
		}}})
	})
	mux.HandleFunc("/token", func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		if r.PostForm.Get("code") != "good" {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"error":"invalid_grant"}`))
			return
		}
		claims := map[string]any{"iss": f.URL, "aud": "dex-id", "exp": time.Now().Add(time.Hour).Unix(), "iat": time.Now().Unix()}
		for k, v := range f.claims {
			claims[k] = v
		}
		header, _ := json.Marshal(map[string]string{"alg": "RS256", "kid": "k1", "typ": "JWT"})
		payload, _ := json.Marshal(claims)
		signing := enc(header) + "." + enc(payload)
		digest := sha256.Sum256([]byte(signing))
		sig, err := rsa.SignPKCS1v15(rand.Reader, key, crypto.SHA256, digest[:])
		if err != nil {
			t.Error(err)
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "at", "token_type": "Bearer", "id_token": signing + "." + enc(sig)})
	})
	return f
}

func dexProvider(t *testing.T, issuer string) auth.Provider {
	t.Helper()
	cfg := auth.LoadOAuthConfig(func(k string) string {
		return map[string]string{"OAUTH_DEX_ISSUER": issuer, "OAUTH_DEX_CLIENT_ID": "dex-id", "OAUTH_DEX_CLIENT_SECRET": "dex-secret"}[k]
	})
	return cfg.Providers["dex"]
}

func TestOIDCProvider(t *testing.T) {
	ctx := t.Context()

	t.Run("signs in", func(t *testing.T) {
		f := newFakeOIDC(t)
		f.claims = map[string]any{"sub": "dex-user-1", "email": "dev@example.com", "email_verified": true}
		p := dexProvider(t, f.URL)
		authURL, err := p.AuthURL("st", "https://x.test/cb")
		if err != nil {
			t.Fatal(err)
		}
		u, _ := url.Parse(authURL)
		if u.Path != "/auth" || u.Query().Get("state") != "st" || u.Query().Get("client_id") != "dex-id" || u.Query().Get("redirect_uri") != "https://x.test/cb" {
			t.Errorf("auth url: %s", authURL)
		}
		got, err := p.Exchange(ctx, "good", "https://x.test/cb")
		if err != nil {
			t.Fatal(err)
		}
		if want := (auth.Profile{ID: "dex-user-1", Email: "dev@example.com", EmailVerified: true}); got != want {
			t.Errorf("profile = %+v, want %+v", got, want)
		}
	})

	t.Run("unverified email", func(t *testing.T) {
		f := newFakeOIDC(t)
		f.claims = map[string]any{"sub": "dex-user-2", "email": "dev@example.com", "email_verified": false}
		got, err := dexProvider(t, f.URL).Exchange(ctx, "good", "https://x.test/cb")
		if err != nil {
			t.Fatal(err)
		}
		if got.ID != "dex-user-2" || got.EmailVerified {
			t.Errorf("profile = %+v", got)
		}
	})

	t.Run("rejected code", func(t *testing.T) {
		f := newFakeOIDC(t)
		if _, err := dexProvider(t, f.URL).Exchange(ctx, "bad", "https://x.test/cb"); !errors.Is(err, auth.ErrOAuthExchange) {
			t.Errorf("err = %v, want ErrOAuthExchange", err)
		}
	})

	t.Run("wrong audience", func(t *testing.T) {
		f := newFakeOIDC(t)
		f.claims = map[string]any{"sub": "x", "aud": "other"}
		if _, err := dexProvider(t, f.URL).Exchange(ctx, "good", "https://x.test/cb"); err == nil || errors.Is(err, auth.ErrOAuthExchange) {
			t.Errorf("err = %v, want a verification failure", err)
		}
	})

	t.Run("unreachable issuer", func(t *testing.T) {
		f := newFakeOIDC(t)
		f.Close()
		p := dexProvider(t, f.URL)
		if _, err := p.AuthURL("st", "https://x.test/cb"); err == nil {
			t.Error("AuthURL succeeded without issuer")
		}
		_, err := p.Exchange(ctx, "good", "https://x.test/cb")
		if err == nil || errors.Is(err, auth.ErrOAuthExchange) {
			t.Errorf("err = %v, want a server error", err)
		}
	})
}
