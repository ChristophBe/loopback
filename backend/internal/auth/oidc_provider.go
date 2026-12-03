package auth

import (
	"context"
	"errors"
	"fmt"
	"sync"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

// oidcProvider signs in with any OpenID Connect provider, such as Dex. It
// discovers the endpoints from <issuer>/.well-known/openid-configuration on
// first use and retries while the issuer is unreachable, so the backend can
// start before the provider does.
type oidcProvider struct {
	issuer, clientID, clientSecret string

	mu       sync.Mutex
	endpoint oauth2.Endpoint
	verifier *oidc.IDTokenVerifier
}

// discover returns the endpoints and the ID token verifier, fetching them
// until it succeeds once.
func (p *oidcProvider) discover(ctx context.Context) (oauth2.Endpoint, *oidc.IDTokenVerifier, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.verifier == nil {
		provider, err := oidc.NewProvider(ctx, p.issuer)
		if err != nil {
			return oauth2.Endpoint{}, nil, fmt.Errorf("discover oidc issuer %s: %w", p.issuer, err)
		}
		p.endpoint = provider.Endpoint()
		p.verifier = provider.Verifier(&oidc.Config{ClientID: p.clientID})
	}
	return p.endpoint, p.verifier, nil
}

func (p *oidcProvider) config(endpoint oauth2.Endpoint, redirectURL string) *oauth2.Config {
	return &oauth2.Config{ClientID: p.clientID, ClientSecret: p.clientSecret, Endpoint: endpoint, RedirectURL: redirectURL, Scopes: []string{oidc.ScopeOpenID, "email"}}
}

func (p *oidcProvider) AuthURL(state, redirectURL string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), providerTimeout)
	defer cancel()
	endpoint, _, err := p.discover(ctx)
	if err != nil {
		return "", err
	}
	return p.config(endpoint, redirectURL).AuthCodeURL(state), nil
}

func (p *oidcProvider) Exchange(ctx context.Context, code, redirectURL string) (Profile, error) {
	ctx, cancel := context.WithTimeout(ctx, providerTimeout)
	defer cancel()
	endpoint, verifier, err := p.discover(ctx)
	if err != nil {
		return Profile{}, err
	}
	token, err := exchangeCode(ctx, p.config(endpoint, redirectURL), code)
	if err != nil {
		return Profile{}, err
	}
	rawID, _ := token.Extra("id_token").(string)
	if rawID == "" {
		return Profile{}, errors.New("token response has no id_token")
	}
	idToken, err := verifier.Verify(ctx, rawID)
	if err != nil {
		return Profile{}, fmt.Errorf("verify id token: %w", err)
	}
	var claims struct {
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
	}
	if err := idToken.Claims(&claims); err != nil {
		return Profile{}, fmt.Errorf("read id token claims: %w", err)
	}
	return Profile{ID: idToken.Subject, Email: claims.Email, EmailVerified: claims.EmailVerified}, nil
}
