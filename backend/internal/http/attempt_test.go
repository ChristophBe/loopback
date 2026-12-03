package http_test

import (
	"fmt"
	"io"
	nethttp "net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/sirupsen/logrus"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/attempt"
	"github.com/ChristophBe/loopback/backend/ent/enttest"
	"github.com/ChristophBe/loopback/backend/ent/exercise"
	"github.com/ChristophBe/loopback/backend/ent/user"
	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
	"github.com/ChristophBe/loopback/backend/internal/gamification"
	"github.com/ChristophBe/loopback/backend/internal/http"
)

type attemptFixture struct {
	api      nethttp.Handler
	db       *ent.Client
	exercise *ent.Exercise
	user     *ent.User
	token    string
	other    *ent.User
	otherTok string
}

func newAttemptFixture(t *testing.T) *attemptFixture {
	t.Helper()
	db := enttest.Open(t, "postgres", testDatabaseURL(t))
	t.Cleanup(func() { _ = db.Close() })
	svc, err := auth.New(db, auth.Config{Secret: []byte(strings.Repeat("s", 32)), AccessTTL: time.Minute, RefreshTTL: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	log := logrus.New()
	log.SetOutput(io.Discard)
	e, err := http.New("test", gamification.Rules{}, log, svc, db)
	if err != nil {
		t.Fatal(err)
	}
	ctx := t.Context()
	n := time.Now().UnixNano()
	f := &attemptFixture{api: e, db: db}
	f.user = db.User.Create().SetEmail(fmt.Sprintf("a%d@example.com", n)).SaveX(ctx)
	f.other = db.User.Create().SetEmail(fmt.Sprintf("b%d@example.com", n)).SaveX(ctx)
	if f.token, _, err = svc.IssueAccessToken(f.user.ID); err != nil {
		t.Fatal(err)
	}
	if f.otherTok, _, err = svc.IssueAccessToken(f.other.ID); err != nil {
		t.Fatal(err)
	}
	c := db.Course.Create().SetLanguage("go").SetProject(fmt.Sprintf("p%d", n)).SetTitle("Course").SaveX(ctx)
	f.exercise = db.Exercise.Create().SetCourse(c).SetSlug("q").SetType("quiz").SetTitle("Quiz").SetPayload(map[string]any{}).SaveX(ctx)
	return f
}

func (f *attemptFixture) post(id int, token, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(nethttp.MethodPost, fmt.Sprintf("/api/v1/exercises/%d/attempts", id), strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	f.api.ServeHTTP(rec, req)
	return rec
}

func (f *attemptFixture) count(t *testing.T, u *ent.User) int {
	t.Helper()
	return f.db.Attempt.Query().Where(attempt.HasUserWith(user.ID(u.ID))).CountX(t.Context())
}

func TestCreateExerciseAttemptStoresAnswers(t *testing.T) {
	f := newAttemptFixture(t)
	got := decode[gen.Attempt](t, f.post(f.exercise.ID, f.token, `{"answers":{"q1":["a","b"]}}`), nethttp.StatusCreated)
	if got.ExerciseId != f.exercise.ID || got.CreatedAt.IsZero() {
		t.Errorf("attempt = %+v", got)
	}
	stored := f.db.Attempt.GetX(t.Context(), got.Id)
	if want := []any{"a", "b"}; fmt.Sprint(stored.Result["q1"]) != fmt.Sprint(want) {
		t.Errorf("result = %v", stored.Result)
	}
	if !stored.CreatedAt.Round(time.Microsecond).Equal(got.CreatedAt) {
		t.Errorf("createdAt %v != stored %v", got.CreatedAt, stored.CreatedAt)
	}
	if stored.QueryUser().OnlyIDX(t.Context()) != f.user.ID || stored.QueryExercise().OnlyIDX(t.Context()) != f.exercise.ID {
		t.Error("attempt belongs to the wrong user or exercise")
	}
}

func TestCreateExerciseAttemptIsNotIdempotent(t *testing.T) {
	f := newAttemptFixture(t)
	first := decode[gen.Attempt](t, f.post(f.exercise.ID, f.token, `{"answers":{}}`), nethttp.StatusCreated)
	second := decode[gen.Attempt](t, f.post(f.exercise.ID, f.token, `{"answers":{}}`), nethttp.StatusCreated)
	if first.Id == second.Id {
		t.Error("both posts returned the same attempt")
	}
	if n := f.count(t, f.user); n != 2 {
		t.Errorf("stored %d attempts, want 2", n)
	}
}

func TestCreateExerciseAttemptSeparatesUsers(t *testing.T) {
	f := newAttemptFixture(t)
	decode[gen.Attempt](t, f.post(f.exercise.ID, f.token, `{"answers":{}}`), nethttp.StatusCreated)
	decode[gen.Attempt](t, f.post(f.exercise.ID, f.otherTok, `{"answers":{"x":1}}`), nethttp.StatusCreated)
	if a, b := f.count(t, f.user), f.count(t, f.other); a != 1 || b != 1 {
		t.Errorf("attempts per user = %d and %d, want 1 and 1", a, b)
	}
}

func TestCreateExerciseAttemptErrors(t *testing.T) {
	f := newAttemptFixture(t)
	tests := []struct {
		name  string
		id    int
		token string
		body  string
		want  int
	}{
		{"unknown exercise", f.exercise.ID + 1000, f.token, `{"answers":{}}`, nethttp.StatusNotFound},
		{"invalid body for unknown exercise", f.exercise.ID + 1000, f.token, `{}`, nethttp.StatusBadRequest},
		{"malformed json", f.exercise.ID, f.token, `{`, nethttp.StatusBadRequest},
		{"missing answers", f.exercise.ID, f.token, `{}`, nethttp.StatusBadRequest},
		{"answers not an object", f.exercise.ID, f.token, `{"answers":[1]}`, nethttp.StatusBadRequest},
		{"no token", f.exercise.ID, "", `{"answers":{}}`, nethttp.StatusUnauthorized},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if rec := f.post(tt.id, tt.token, tt.body); rec.Code != tt.want {
				t.Errorf("status = %d, want %d: %s", rec.Code, tt.want, rec.Body.String())
			}
		})
	}
	if n := f.db.Attempt.Query().Where(attempt.HasExerciseWith(exercise.ID(f.exercise.ID))).CountX(t.Context()); n != 0 {
		t.Errorf("failed requests stored %d attempts", n)
	}
}
