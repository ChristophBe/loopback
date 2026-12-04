package http

import (
	"context"
	"errors"
	nethttp "net/http"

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
// state cookie, so a state works once. A redirect with a code also sets the binding cookie that
// the exchange needs. A forged or mismatching state keeps the cookie, so that it cannot delete
// the cookie of another flow.
func (s *Server) FinishOAuth(ctx context.Context, req gen.FinishOAuthRequestObject) (gen.FinishOAuthResponseObject, error) {
	var cookieNonce string
	if req.Params.OauthState != nil {
		cookieNonce = *req.Params.OauthState
	}
	code, binding, err := s.auth.FinishOAuth(ctx, string(req.Provider), req.Params.Code, req.Params.State, cookieNonce)
	clearCookie := s.auth.ClearOAuthStateCookie().String()
	redirect := func(location string, cookies ...string) (gen.FinishOAuthResponseObject, error) {
		return redirectWithCookies{location: location, cookies: cookies}, nil
	}
	failure := func(errCode gen.ErrorError, cookies ...string) (gen.FinishOAuthResponseObject, error) {
		return redirect(s.auth.WebCallbackURL("", string(errCode)), cookies...)
	}
	switch {
	case errors.Is(err, auth.ErrUnknownProvider):
		return gen.FinishOAuth404JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.NotFound}}, nil
	case errors.Is(err, auth.ErrInvalidState):
		return failure(gen.InvalidRequest)
	case errors.Is(err, auth.ErrOAuthExchange):
		return failure(gen.InvalidGrant, clearCookie)
	case errors.Is(err, auth.ErrEmailUnverified):
		return failure(gen.AccessDenied, clearCookie)
	case errors.Is(err, auth.ErrUnverifiedAccount):
		return failure(gen.Conflict, clearCookie)
	case err != nil:
		return nil, err
	}
	return redirect(s.auth.WebCallbackURL(code, ""), clearCookie, s.auth.OAuthBindingCookie(binding).String())
}

// redirectWithCookies is the 302 of the callback. The generated response carries one
// Set-Cookie header; the callback sets two cookies, so it writes them itself.
type redirectWithCookies struct {
	location string
	cookies  []string
}

func (r redirectWithCookies) VisitFinishOAuthResponse(w nethttp.ResponseWriter) error {
	for _, c := range r.cookies {
		w.Header().Add("Set-Cookie", c)
	}
	return gen.FinishOAuth302Response{Headers: gen.FinishOAuth302ResponseHeaders{Location: &r.location}}.VisitFinishOAuthResponse(w)
}

// ExchangeOAuthCode trades the one-time code of the callback redirect for a token pair. The
// code only works together with the binding cookie of the browser that finished the sign-in.
// Every answer deletes that cookie.
func (s *Server) ExchangeOAuthCode(ctx context.Context, req gen.ExchangeOAuthCodeRequestObject) (gen.ExchangeOAuthCodeResponseObject, error) {
	clearCookie := s.auth.ClearOAuthBindingCookie().String()
	if req.Body == nil || req.Body.Code == "" {
		return gen.ExchangeOAuthCode400JSONResponse{Body: gen.Error{Error: gen.InvalidRequest}, Headers: gen.ExchangeOAuthCode400ResponseHeaders{SetCookie: &clearCookie}}, nil
	}
	var binding string
	if req.Params.OauthBinding != nil {
		binding = *req.Params.OauthBinding
	}
	tokens, err := s.auth.ExchangeOAuthCode(ctx, req.Body.Code, binding)
	if errors.Is(err, auth.ErrInvalidToken) {
		return gen.ExchangeOAuthCode401JSONResponse{Body: gen.Error{Error: gen.InvalidGrant}, Headers: gen.ExchangeOAuthCode401ResponseHeaders{SetCookie: &clearCookie}}, nil
	}
	if err != nil {
		return nil, err
	}
	return gen.ExchangeOAuthCode200JSONResponse{Body: gen.TokenResponse{
		AccessToken:  tokens.AccessToken,
		RefreshToken: tokens.RefreshToken,
		ExpiresIn:    int(tokens.ExpiresIn.Seconds()),
	}, Headers: gen.ExchangeOAuthCode200ResponseHeaders{SetCookie: &clearCookie}}, nil
}
