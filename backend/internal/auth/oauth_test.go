package auth_test

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/ChristophBe/loopback/backend/ent/identity"
	"github.com/ChristophBe/loopback/backend/internal/auth"
)

// fakeProvider is an OAuth provider without network access.
type fakeProvider struct {
	profile auth.Profile
	err     error
}

func (f *fakeProvider) AuthURL(state, redirectURL string) (string, error) {
	return "https://provider.test/authorize?" + url.Values{"state": {state}, "redirect_uri": {redirectURL}}.Encode(), nil
}

func (f *fakeProvider) Exchange(_ context.Context, code, _ string) (auth.Profile, error) {
	if code != "good" {
		return auth.Profile{}, fmt.Errorf("%w: bad code", auth.ErrOAuthExchange)
	}
	return f.profile, f.err
}

func stateOf(t *testing.T, authURL string) string {
	t.Helper()
	u, err := url.Parse(authURL)
	if err != nil {
		t.Fatal(err)
	}
	return u.Query().Get("state")
}

func TestOAuthFlow(t *testing.T) {
	db := newDB(t)
	svc, clk := newService(t, db)
	suffix := time.Now().UnixNano()
	email := fmt.Sprintf("Oauth-%d@Example.com", suffix)
	gh := &fakeProvider{profile: auth.Profile{ID: fmt.Sprintf("gh-%d", suffix), Email: email, EmailVerified: true}}
	svc.ConfigureOAuth(auth.OAuthConfig{BaseURL: "https://loopback.test/api/v1/", Providers: map[string]auth.Provider{"github": gh}})
	ctx := t.Context()

	start := func(provider string) (string, string) {
		authURL, cookie, err := svc.StartOAuth(provider)
		if err != nil {
			t.Fatalf("start %s: %v", provider, err)
		}
		return stateOf(t, authURL), cookie.Value
	}

	t.Run("start", func(t *testing.T) {
		authURL, cookie, err := svc.StartOAuth("github")
		if err != nil {
			t.Fatal(err)
		}
		u, _ := url.Parse(authURL)
		if got := u.Query().Get("redirect_uri"); got != "https://loopback.test/api/v1/auth/oauth/github/callback" {
			t.Errorf("redirect_uri = %q", got)
		}
		if cookie.Name != auth.OAuthStateCookie || !cookie.HttpOnly || !cookie.Secure || cookie.Value == "" || cookie.Path != "/api/v1/auth/oauth" {
			t.Errorf("cookie = %+v", cookie)
		}
		if _, _, err := svc.StartOAuth("google"); !errors.Is(err, auth.ErrUnknownProvider) {
			t.Errorf("unconfigured provider: %v", err)
		}
	})

	t.Run("creates user and identity", func(t *testing.T) {
		state, nonce := start("github")
		code, binding, err := svc.FinishOAuth(ctx, "github", "good", state, nonce)
		if err != nil {
			t.Fatal(err)
		}
		tokens, err := svc.ExchangeOAuthCode(ctx, code, binding)
		if err != nil {
			t.Fatal(err)
		}
		id, err := svc.ParseAccessToken(tokens.AccessToken)
		if err != nil {
			t.Fatal(err)
		}
		ident := db.Identity.Query().Where(identity.ProviderUserID(gh.profile.ID)).WithUser().OnlyX(ctx)
		if ident.Provider != identity.ProviderGithub || ident.Edges.User.ID != id || ident.Edges.User.Email != fmt.Sprintf("oauth-%d@example.com", suffix) {
			t.Errorf("identity = %+v, user = %+v", ident, ident.Edges.User)
		}
	})

	t.Run("signs in again with the same identity", func(t *testing.T) {
		state, nonce := start("github")
		code, binding, err := svc.FinishOAuth(ctx, "github", "good", state, nonce)
		if err != nil {
			t.Fatal(err)
		}
		tokens, err := svc.ExchangeOAuthCode(ctx, code, binding)
		if err != nil {
			t.Fatal(err)
		}
		ident := db.Identity.Query().Where(identity.ProviderUserID(gh.profile.ID)).WithUser().OnlyX(ctx)
		if id, _ := svc.ParseAccessToken(tokens.AccessToken); id != ident.Edges.User.ID {
			t.Errorf("signed in as %d, want %d", id, ident.Edges.User.ID)
		}
	})

	t.Run("links to the user with the same verified email", func(t *testing.T) {
		existing := newUser(t, db)
		existing.Update().SetEmailVerified(true).ExecX(ctx)
		svc.ConfigureOAuth(auth.OAuthConfig{BaseURL: "https://loopback.test", Providers: map[string]auth.Provider{
			"github": &fakeProvider{profile: auth.Profile{ID: fmt.Sprintf("gh-link-%d", suffix), Email: existing.Email, EmailVerified: true}},
		}})
		state, nonce := start("github")
		code, binding, err := svc.FinishOAuth(ctx, "github", "good", state, nonce)
		if err != nil {
			t.Fatal(err)
		}
		tokens, err := svc.ExchangeOAuthCode(ctx, code, binding)
		if err != nil {
			t.Fatal(err)
		}
		if id, _ := svc.ParseAccessToken(tokens.AccessToken); id != existing.ID {
			t.Errorf("signed in as %d, want %d", id, existing.ID)
		}
		if n := existing.QueryIdentities().CountX(ctx); n != 1 {
			t.Errorf("identities = %d, want 1", n)
		}
	})

	t.Run("exchanges the code once", func(t *testing.T) {
		state, nonce := start("github")
		code, binding, err := svc.FinishOAuth(ctx, "github", "good", state, nonce)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := svc.ExchangeOAuthCode(ctx, code, binding); err != nil {
			t.Fatal(err)
		}
		if _, err := svc.ExchangeOAuthCode(ctx, code, binding); !errors.Is(err, auth.ErrInvalidToken) {
			t.Errorf("reuse: err = %v, want ErrInvalidToken", err)
		}
	})

	t.Run("binds the code to the cookie", func(t *testing.T) {
		svc.ConfigureOAuth(auth.OAuthConfig{BaseURL: "https://loopback.test/api/v1", Providers: map[string]auth.Provider{"github": gh}})
		state, nonce := start("github")
		code, binding, err := svc.FinishOAuth(ctx, "github", "good", state, nonce)
		if err != nil {
			t.Fatal(err)
		}
		c := svc.OAuthBindingCookie(binding)
		if c.Name != auth.OAuthBindingCookie || c.Value != binding || !c.HttpOnly || !c.Secure || c.Path != "/api/v1/auth/oauth/exchange" || c.MaxAge != 60 {
			t.Errorf("cookie = %+v", c)
		}
		if c := svc.ClearOAuthBindingCookie(); c.Value != "" || c.MaxAge >= 0 || c.Path != "/api/v1/auth/oauth/exchange" {
			t.Errorf("clear cookie = %+v", c)
		}
		for name, wrong := range map[string]string{"missing": "", "wrong": binding + "x", "state cookie": nonce} {
			if _, err := svc.ExchangeOAuthCode(ctx, code, wrong); !errors.Is(err, auth.ErrInvalidToken) {
				t.Errorf("%s: err = %v, want ErrInvalidToken", name, err)
			}
		}
		// The failed attempts did not consume the code.
		if _, err := svc.ExchangeOAuthCode(ctx, code, binding); err != nil {
			t.Errorf("exchange with the cookie after failed attempts: %v", err)
		}
		if _, err := svc.ExchangeOAuthCode(ctx, code, binding); !errors.Is(err, auth.ErrInvalidToken) {
			t.Errorf("reuse: err = %v, want ErrInvalidToken", err)
		}
	})

	t.Run("rejects an expired, forged or unknown code", func(t *testing.T) {
		state, nonce := start("github")
		code, binding, err := svc.FinishOAuth(ctx, "github", "good", state, nonce)
		if err != nil {
			t.Fatal(err)
		}
		payload, _, _ := strings.Cut(code, ".")
		for name, c := range map[string]string{
			"empty":      "",
			"garbage":    "abc",
			"forged":     payload + ".AAAA",
			"tampered":   code[:len(code)-2] + "AA",
			"state":      state,
			"no payload": "." + code,
		} {
			if _, err := svc.ExchangeOAuthCode(ctx, c, binding); !errors.Is(err, auth.ErrInvalidToken) {
				t.Errorf("%s: err = %v, want ErrInvalidToken", name, err)
			}
		}
		clk.advance(61 * time.Second)
		if _, err := svc.ExchangeOAuthCode(ctx, code, binding); !errors.Is(err, auth.ErrInvalidToken) {
			t.Errorf("expired: err = %v, want ErrInvalidToken", err)
		}
	})

	t.Run("builds the web callback url", func(t *testing.T) {
		svc.ConfigureOAuth(auth.OAuthConfig{BaseURL: "https://loopback.test", WebBaseURL: "https://app.test/", Providers: map[string]auth.Provider{"github": gh}})
		if got := svc.WebCallbackURL("a.b", ""); got != "https://app.test/auth/callback?code=a.b" {
			t.Errorf("code url = %s", got)
		}
		if got := svc.WebCallbackURL("", "conflict"); got != "https://app.test/auth/callback?error=conflict" {
			t.Errorf("error url = %s", got)
		}
	})

	t.Run("sets email_verified on a new user", func(t *testing.T) {
		if !db.Identity.Query().Where(identity.ProviderUserID(gh.profile.ID)).QueryUser().OnlyX(ctx).EmailVerified {
			t.Error("user created by OAuth is not verified")
		}
	})

	t.Run("does not link to a user with an unverified email", func(t *testing.T) {
		existing := newUser(t, db)
		profile := auth.Profile{ID: fmt.Sprintf("gh-unv-%d", suffix), Email: existing.Email, EmailVerified: true}
		svc.ConfigureOAuth(auth.OAuthConfig{BaseURL: "https://loopback.test", Providers: map[string]auth.Provider{"github": &fakeProvider{profile: profile}}})
		state, nonce := start("github")
		if _, _, err := svc.FinishOAuth(ctx, "github", "good", state, nonce); !errors.Is(err, auth.ErrUnverifiedAccount) {
			t.Fatalf("err = %v, want ErrUnverifiedAccount", err)
		}
		if n := existing.QueryIdentities().CountX(ctx); n != 0 {
			t.Errorf("identities = %d, want 0", n)
		}
		if db.Identity.Query().Where(identity.ProviderUserID(profile.ID)).ExistX(ctx) {
			t.Error("identity was created")
		}
	})

	t.Run("clears the state cookie", func(t *testing.T) {
		c := svc.ClearOAuthStateCookie()
		if c.Name != auth.OAuthStateCookie || c.Value != "" || c.MaxAge >= 0 || c.Path != "/auth/oauth" {
			t.Errorf("cookie = %+v", c)
		}
	})

	t.Run("rejects the state", func(t *testing.T) {
		svc.ConfigureOAuth(auth.OAuthConfig{BaseURL: "https://loopback.test", Providers: map[string]auth.Provider{"github": gh, "google": gh}})
		state, nonce := start("github")
		_, otherNonce := start("github")
		googleState, googleNonce := start("google")
		cases := map[string][3]string{
			"missing cookie":    {"github", state, ""},
			"wrong cookie":      {"github", state, otherNonce},
			"empty state":       {"github", "", nonce},
			"garbage state":     {"github", "a.b.c.d", nonce},
			"forged signature":  {"github", state[:len(state)-2] + "AA", nonce},
			"other provider":    {"google", state, nonce},
			"provider mismatch": {"github", googleState, googleNonce},
		}
		for name, c := range cases {
			if _, _, err := svc.FinishOAuth(ctx, c[0], "good", c[1], c[2]); !errors.Is(err, auth.ErrInvalidState) {
				t.Errorf("%s: err = %v, want ErrInvalidState", name, err)
			}
		}
		clk.advance(11 * time.Minute)
		if _, _, err := svc.FinishOAuth(ctx, "github", "good", state, nonce); !errors.Is(err, auth.ErrInvalidState) {
			t.Errorf("expired: err = %v", err)
		}
	})

	t.Run("rejects the provider response", func(t *testing.T) {
		svc.ConfigureOAuth(auth.OAuthConfig{BaseURL: "https://loopback.test", Providers: map[string]auth.Provider{
			"github": gh,
			"google": &fakeProvider{profile: auth.Profile{ID: "g1", Email: "x@example.com"}},
		}})
		state, nonce := start("github")
		if _, _, err := svc.FinishOAuth(ctx, "github", "bad", state, nonce); !errors.Is(err, auth.ErrOAuthExchange) {
			t.Errorf("bad code: %v", err)
		}
		state, nonce = start("google")
		if _, _, err := svc.FinishOAuth(ctx, "google", "good", state, nonce); !errors.Is(err, auth.ErrEmailUnverified) {
			t.Errorf("unverified email: %v", err)
		}
		if _, _, err := svc.FinishOAuth(ctx, "gitlab", "good", state, nonce); !errors.Is(err, auth.ErrUnknownProvider) {
			t.Errorf("unknown provider: %v", err)
		}
	})
}

func TestLoadOAuthConfig(t *testing.T) {
	env := func(m map[string]string) func(string) string { return func(k string) string { return m[k] } }
	cfg := auth.LoadOAuthConfig(env(nil))
	if cfg.BaseURL != "http://localhost:8080/api/v1" || cfg.WebBaseURL != "http://localhost:5173" || len(cfg.Providers) != 0 {
		t.Errorf("defaults: %+v", cfg)
	}
	cfg = auth.LoadOAuthConfig(env(map[string]string{
		"OAUTH_BASE_URL":             "https://x.test/api/v1",
		"WEB_BASE_URL":               "https://app.x.test",
		"OAUTH_GITHUB_CLIENT_ID":     "id",
		"OAUTH_GITHUB_CLIENT_SECRET": "secret",
		"OAUTH_GOOGLE_CLIENT_ID":     "id-only",
		"OAUTH_DEX_ISSUER":           "https://dex.test",
		"OAUTH_DEX_CLIENT_ID":        "id",
	}))
	if cfg.BaseURL != "https://x.test/api/v1" || cfg.WebBaseURL != "https://app.x.test" || cfg.Providers["github"] == nil || cfg.Providers["google"] != nil || cfg.Providers["dex"] != nil {
		t.Errorf("configured: %+v", cfg)
	}
	ghURL, _ := cfg.Providers["github"].AuthURL("st", "https://x.test/cb")
	u, _ := url.Parse(ghURL)
	if u.Host != "github.com" || u.Query().Get("state") != "st" || u.Query().Get("client_id") != "id" || u.Query().Get("redirect_uri") != "https://x.test/cb" {
		t.Errorf("github auth url: %s", u)
	}
	cfg = auth.LoadOAuthConfig(env(map[string]string{"OAUTH_DEX_ISSUER": "https://dex.test", "OAUTH_DEX_CLIENT_ID": "id", "OAUTH_DEX_CLIENT_SECRET": "secret"}))
	if cfg.Providers["dex"] == nil {
		t.Error("dex is not registered with issuer, id and secret")
	}
}
