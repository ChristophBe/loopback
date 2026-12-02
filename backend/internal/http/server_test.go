package http_test

import (
	"encoding/json"
	"io"
	nethttp "net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/sirupsen/logrus"

	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
	"github.com/ChristophBe/loopback/backend/internal/gamification"
	"github.com/ChristophBe/loopback/backend/internal/http"
)

func newServer() nethttp.Handler {
	srv, _ := newServerWithToken()
	return srv
}

func newServerWithToken() (nethttp.Handler, string) {
	log := logrus.New()
	log.SetOutput(io.Discard)
	svc, err := auth.New(nil, auth.Config{Secret: []byte(strings.Repeat("s", 32)), AccessTTL: time.Minute, RefreshTTL: time.Hour})
	if err != nil {
		panic(err)
	}
	e, err := http.New("test", gamification.Rules{XpPerLesson: 50, LevelXp: []int{500, 600}, DailyGoalLessons: 1}, log, svc, nil)
	if err != nil {
		panic(err)
	}
	token, _, err := svc.IssueAccessToken(1)
	if err != nil {
		panic(err)
	}
	return e, token
}

func TestHealth(t *testing.T) {
	rec := httptest.NewRecorder()
	newServer().ServeHTTP(rec, httptest.NewRequest(nethttp.MethodGet, "/api/v1/healthz", nil))

	if rec.Code != nethttp.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var got gen.Health
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Status != gen.Ok {
		t.Errorf("status = %q, want %q", got.Status, gen.Ok)
	}
}

func TestConfig(t *testing.T) {
	rec := httptest.NewRecorder()
	newServer().ServeHTTP(rec, httptest.NewRequest(nethttp.MethodGet, "/api/v1/config", nil))

	if rec.Code != nethttp.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var got gen.Config
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Version != "test" || got.Gamification.XpPerLesson != 50 {
		t.Errorf("config = %+v", got)
	}
	if !slices.Equal(got.Gamification.LevelXp, []int{500, 600}) {
		t.Errorf("levelXp = %v, want [500 600]", got.Gamification.LevelXp)
	}
}

func TestAuthEndpointsNotImplemented(t *testing.T) {
	tests := []struct {
		method string
		path   string
		body   string
	}{
		{nethttp.MethodPost, "/api/v1/auth/magic-link", `{"email":"a@example.com"}`},
	}
	for _, tt := range tests {
		t.Run(tt.method+" "+tt.path, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, tt.path, strings.NewReader(tt.body))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			newServer().ServeHTTP(rec, req)

			if rec.Code != nethttp.StatusNotImplemented {
				t.Fatalf("status = %d, want 501", rec.Code)
			}
		})
	}
}

func TestProgressEndpointsNotImplemented(t *testing.T) {
	tests := []struct {
		method string
		path   string
		body   string
	}{
		{nethttp.MethodPost, "/api/v1/lessons/1/completions", `{"passed":true,"tests":[{"name":"TestX","status":"pass"}]}`},
		{nethttp.MethodPost, "/api/v1/exercises/1/attempts", `{"answers":{}}`},
		{nethttp.MethodGet, "/api/v1/me/stats", ""},
		{nethttp.MethodGet, "/api/v1/me/xp-events", ""},
	}
	srv, token := newServerWithToken()
	for _, tt := range tests {
		t.Run(tt.method+" "+tt.path, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, tt.path, strings.NewReader(tt.body))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Authorization", "Bearer "+token)
			req.Header.Set("Idempotency-Key", "k1")
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)

			if rec.Code != nethttp.StatusNotImplemented {
				t.Fatalf("status = %d, want 501", rec.Code)
			}
		})
	}
}

func TestProgressEndpointsRequireToken(t *testing.T) {
	for _, path := range []string{"/api/v1/me", "/api/v1/me/progress", "/api/v1/me/stats", "/api/v1/me/xp-events"} {
		rec := httptest.NewRecorder()
		newServer().ServeHTTP(rec, httptest.NewRequest(nethttp.MethodGet, path, nil))
		if rec.Code != nethttp.StatusUnauthorized {
			t.Errorf("%s status = %d, want 401", path, rec.Code)
		}
	}
}

// The middleware matches routes by their Echo path, so every operation of the
// spec must be registered under exactly that path. Otherwise it would be open.
func TestSpecRoutesAreRegistered(t *testing.T) {
	log := logrus.New()
	log.SetOutput(io.Discard)
	svc, err := auth.New(nil, auth.Config{Secret: []byte(strings.Repeat("s", 32)), AccessTTL: time.Minute, RefreshTTL: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	e, err := http.New("test", gamification.Rules{}, log, svc, nil)
	if err != nil {
		t.Fatal(err)
	}
	registered := map[string]bool{}
	for _, r := range e.Routes() {
		registered[r.Method+" "+r.Path] = true
	}
	spec, err := gen.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	for path, item := range spec.Paths.Map() {
		for method := range item.Operations() {
			echoPath := http.BasePath + strings.NewReplacer("{", ":", "}", "").Replace(path)
			if !registered[method+" "+echoPath] {
				t.Errorf("%s %s is not registered", method, echoPath)
			}
		}
	}
}

func TestTokenResponsesAreNotCached(t *testing.T) {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(nethttp.MethodPost, "/api/v1/auth/magic-link", strings.NewReader(`{"email":"a@example.com"}`))
	req.Header.Set("Content-Type", "application/json")
	newServer().ServeHTTP(rec, req)
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("Cache-Control = %q", rec.Header().Get("Cache-Control"))
	}
}
