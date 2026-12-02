package http

import (
	"context"
	"errors"

	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
)

// StartOAuth redirects to the provider and sets the state cookie.
func (s *Server) StartOAuth(_ context.Context, req gen.StartOAuthRequestObject) (gen.StartOAuthResponseObject, error) {
	url, cookie, err := s.auth.StartOAuth(string(req.Provider))
	if errors.Is(err, auth.ErrUnknownProvider) {
		return gen.StartOAuth404JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.NotFound}}, nil
	}
	if err != nil {
		return nil, err
	}
	setCookie := cookie.String()
	return gen.StartOAuth302Response{Headers: gen.StartOAuth302ResponseHeaders{Location: &url, SetCookie: &setCookie}}, nil
}

// FinishOAuth checks the state, signs the provider account in and redirects to the web app
// with a one-time code, or with an error code. Every redirect after the state check clears the
// state cookie, so a state works once. A forged or mismatching state keeps the cookie, so that
// it cannot delete the cookie of another flow.
func (s *Server) FinishOAuth(ctx context.Context, req gen.FinishOAuthRequestObject) (gen.FinishOAuthResponseObject, error) {
	var cookieNonce string
	if req.Params.OauthState != nil {
		cookieNonce = *req.Params.OauthState
	}
	code, err := s.auth.FinishOAuth(ctx, string(req.Provider), req.Params.Code, req.Params.State, cookieNonce)
	clearCookie := s.auth.ClearOAuthStateCookie().String()
	redirect := func(location string, cookie *string) (gen.FinishOAuthResponseObject, error) {
		return gen.FinishOAuth302Response{Headers: gen.FinishOAuth302ResponseHeaders{Location: &location, SetCookie: cookie}}, nil
	}
	failure := func(errCode gen.ErrorError, cookie *string) (gen.FinishOAuthResponseObject, error) {
		return redirect(s.auth.WebCallbackURL("", string(errCode)), cookie)
	}
	switch {
	case errors.Is(err, auth.ErrUnknownProvider):
		return gen.FinishOAuth404JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.NotFound}}, nil
	case errors.Is(err, auth.ErrInvalidState):
		return failure(gen.InvalidRequest, nil)
	case errors.Is(err, auth.ErrOAuthExchange):
		return failure(gen.InvalidGrant, &clearCookie)
	case errors.Is(err, auth.ErrEmailUnverified):
		return failure(gen.AccessDenied, &clearCookie)
	case errors.Is(err, auth.ErrUnverifiedAccount):
		return failure(gen.Conflict, &clearCookie)
	case err != nil:
		return nil, err
	}
	return redirect(s.auth.WebCallbackURL(code, ""), &clearCookie)
}

// ExchangeOAuthCode trades the one-time code of the callback redirect for a token pair.
func (s *Server) ExchangeOAuthCode(ctx context.Context, req gen.ExchangeOAuthCodeRequestObject) (gen.ExchangeOAuthCodeResponseObject, error) {
	if req.Body == nil || req.Body.Code == "" {
		return gen.ExchangeOAuthCode400JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.InvalidRequest}}, nil
	}
	tokens, err := s.auth.ExchangeOAuthCode(ctx, req.Body.Code)
	if errors.Is(err, auth.ErrInvalidToken) {
		return gen.ExchangeOAuthCode401JSONResponse{Error: gen.InvalidGrant}, nil
	}
	if err != nil {
		return nil, err
	}
	return gen.ExchangeOAuthCode200JSONResponse{TokensJSONResponse: gen.TokensJSONResponse{
		AccessToken:  tokens.AccessToken,
		RefreshToken: tokens.RefreshToken,
		ExpiresIn:    int(tokens.ExpiresIn.Seconds()),
	}}, nil
}
