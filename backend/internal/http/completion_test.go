package http_test

import (
	"fmt"
	"io"
	nethttp "net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/sirupsen/logrus"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/completion"
	"github.com/ChristophBe/loopback/backend/ent/enttest"
	"github.com/ChristophBe/loopback/backend/ent/predicate"
	"github.com/ChristophBe/loopback/backend/ent/streakday"
	"github.com/ChristophBe/loopback/backend/ent/user"
	"github.com/ChristophBe/loopback/backend/ent/xpevent"
	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
	"github.com/ChristophBe/loopback/backend/internal/gamification"
	"github.com/ChristophBe/loopback/backend/internal/http"
)

// testRules mirror the shape of api/gamification.yaml with small numbers.
var testRules = gamification.Rules{XpPerLesson: 50, LevelXp: []int{100, 200}, DailyGoalLessons: 1}

type completionFixture struct {
	api     nethttp.Handler
	db      *ent.Client
	token   string
	user    *ent.User
	lessons []*ent.Lesson // three lessons of one course, in order
	other   *ent.Lesson   // first lesson of another course
}

func newCompletionFixture(t *testing.T) *completionFixture {
	t.Helper()
	db := enttest.Open(t, "postgres", testDatabaseURL(t))
	t.Cleanup(func() { _ = db.Close() })

	svc, err := auth.New(db, auth.Config{Secret: []byte(strings.Repeat("s", 32)), AccessTTL: time.Minute, RefreshTTL: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	log := logrus.New()
	log.SetOutput(io.Discard)
	e, err := http.New("test", testRules, log, svc, db)
	if err != nil {
		t.Fatal(err)
	}

	ctx := t.Context()
	n := time.Now().UnixNano()
	u := db.User.Create().SetEmail(fmt.Sprintf("u%d@example.com", n)).SaveX(ctx)
	token, _, err := svc.IssueAccessToken(u.ID)
	if err != nil {
		t.Fatal(err)
	}
	f := &completionFixture{api: e, db: db, token: token, user: u}
	newLesson := func(c *ent.Course, order int) *ent.Lesson {
		return db.Lesson.Create().SetCourse(c).SetSlug(fmt.Sprintf("l%d", order)).SetOrder(order).
			SetTitle("Lesson").SetMinutes(5).SetXp(50).SaveX(ctx)
	}
	c := db.Course.Create().SetLanguage("go").SetProject(fmt.Sprintf("p%d", n)).SetTitle("Course").SaveX(ctx)
	// Gaps in the order must not matter: the previous lesson is the next lower one.
	f.lessons = []*ent.Lesson{newLesson(c, 1), newLesson(c, 3), newLesson(c, 7)}
	oc := db.Course.Create().SetLanguage("rust").SetProject(fmt.Sprintf("p%d", n)).SetTitle("Other").SaveX(ctx)
	f.other = newLesson(oc, 1)
	return f
}

const greenBody = `{"passed":true,"tests":[{"name":"TestA","status":"pass"}]}`

func (f *completionFixture) complete(lessonID int, key, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(nethttp.MethodPost, fmt.Sprintf("/api/v1/lessons/%d/completions", lessonID), strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+f.token)
	if key != "" {
		req.Header.Set("Idempotency-Key", key)
	}
	rec := httptest.NewRecorder()
	f.api.ServeHTTP(rec, req)
	return rec
}

func (f *completionFixture) mine() predicate.Completion {
	return completion.HasUserWith(user.ID(f.user.ID))
}

func (f *completionFixture) count(t *testing.T) int {
	t.Helper()
	return f.db.Completion.Query().Where(f.mine()).CountX(t.Context())
}

func (f *completionFixture) awarded(t *testing.T, key string) bool {
	t.Helper()
	return f.db.Completion.Query().Where(f.mine(), completion.IdempotencyKey(key)).OnlyX(t.Context()).Awarded
}

func TestCompleteLessonStoresPassingResult(t *testing.T) {
	f := newCompletionFixture(t)
	first := f.lessons[0]
	got := decode[gen.Completion](t, f.complete(first.ID, "k1", greenBody), nethttp.StatusCreated)
	if got.LessonId != first.ID || got.CompletedAt.IsZero() {
		t.Errorf("completion = %+v", got)
	}
	if !f.awarded(t, "k1") {
		t.Error("first completion should be marked as awarded")
	}
	if n := f.count(t); n != 1 {
		t.Errorf("stored %d completions, want 1", n)
	}
}

func TestCompleteLessonEnforcesTheFixedPath(t *testing.T) {
	f := newCompletionFixture(t)
	l := f.lessons
	if rec := f.complete(l[1].ID, "k1", greenBody); rec.Code != nethttp.StatusConflict {
		t.Fatalf("lesson 2 first = %d, want 409: %s", rec.Code, rec.Body.String())
	}
	if rec := f.complete(l[2].ID, "k2", greenBody); rec.Code != nethttp.StatusConflict {
		t.Fatalf("lesson 3 first = %d, want 409", rec.Code)
	}
	if n := f.count(t); n != 0 {
		t.Fatalf("a rejected completion was stored (%d)", n)
	}
	// Another course starts at its own first lesson.
	decode[gen.Completion](t, f.complete(f.other.ID, "k3", greenBody), nethttp.StatusCreated)
	// In order the whole path works; skipping one still fails.
	decode[gen.Completion](t, f.complete(l[0].ID, "k4", greenBody), nethttp.StatusCreated)
	if rec := f.complete(l[2].ID, "k5", greenBody); rec.Code != nethttp.StatusConflict {
		t.Fatalf("skipping lesson 2 = %d, want 409", rec.Code)
	}
	decode[gen.Completion](t, f.complete(l[1].ID, "k6", greenBody), nethttp.StatusCreated)
	decode[gen.Completion](t, f.complete(l[2].ID, "k7", greenBody), nethttp.StatusCreated)
}

func TestCompleteLessonOnlyCountsOwnCompletions(t *testing.T) {
	f := newCompletionFixture(t)
	stranger := f.db.User.Create().SetEmail("stranger" + f.user.Email).SaveX(t.Context())
	f.db.Completion.Create().SetIdempotencyKey("theirs").SetUser(stranger).SetLesson(f.lessons[0]).SaveX(t.Context())
	if rec := f.complete(f.lessons[1].ID, "k1", greenBody); rec.Code != nethttp.StatusConflict {
		t.Fatalf("status = %d, want 409", rec.Code)
	}
}

func TestCompleteLessonRedoIsStoredWithoutXP(t *testing.T) {
	f := newCompletionFixture(t)
	first := f.lessons[0]
	decode[gen.Completion](t, f.complete(first.ID, "k1", greenBody), nethttp.StatusCreated)
	decode[gen.Completion](t, f.complete(first.ID, "k2", greenBody), nethttp.StatusCreated)
	if !f.awarded(t, "k1") || f.awarded(t, "k2") {
		t.Error("only the first completion may be awarded")
	}
	if n := f.count(t); n != 2 {
		t.Errorf("stored %d completions, want 2", n)
	}
	// Redoing an earlier lesson does not depend on the order check.
	decode[gen.Completion](t, f.complete(f.lessons[1].ID, "k3", greenBody), nethttp.StatusCreated)
	decode[gen.Completion](t, f.complete(first.ID, "k4", greenBody), nethttp.StatusCreated)
	if f.awarded(t, "k4") {
		t.Error("redo must not be awarded")
	}
}

func TestCompleteLessonErrors(t *testing.T) {
	f := newCompletionFixture(t)
	first := f.lessons[0].ID
	tests := []struct {
		name     string
		lessonID int
		key      string
		body     string
		want     int
	}{
		{"unknown lesson", first + 100000, "k", greenBody, nethttp.StatusNotFound},
		{"failing result", first, "k", `{"passed":false,"tests":[{"name":"TestA","status":"fail"}]}`, nethttp.StatusBadRequest},
		{"malformed body", first, "k", `{"passed":`, nethttp.StatusBadRequest},
		{"missing key", first, "", greenBody, nethttp.StatusBadRequest},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if rec := f.complete(tt.lessonID, tt.key, tt.body); rec.Code != tt.want {
				t.Errorf("status = %d, want %d: %s", rec.Code, tt.want, rec.Body.String())
			}
		})
	}
	if n := f.count(t); n != 0 {
		t.Errorf("stored %d completions, want 0", n)
	}
}

func TestCompleteLessonRequiresAuth(t *testing.T) {
	f := newCompletionFixture(t)
	req := httptest.NewRequest(nethttp.MethodPost, fmt.Sprintf("/api/v1/lessons/%d/completions", f.lessons[0].ID), strings.NewReader(greenBody))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", "k")
	rec := httptest.NewRecorder()
	f.api.ServeHTTP(rec, req)
	if rec.Code != nethttp.StatusUnauthorized {
		t.Errorf("status = %d, want 401", rec.Code)
	}
}

func TestCompleteLessonReplaysTheSameKey(t *testing.T) {
	f := newCompletionFixture(t)
	first := decode[gen.Completion](t, f.complete(f.lessons[0].ID, "k1", greenBody), nethttp.StatusCreated)
	again := decode[gen.Completion](t, f.complete(f.lessons[0].ID, "k1", greenBody), nethttp.StatusOK)
	if !again.CompletedAt.Equal(first.CompletedAt) {
		t.Errorf("replay = %+v, want %+v", again, first)
	}
	if rec := f.complete(f.other.ID, "k1", greenBody); rec.Code != nethttp.StatusConflict {
		t.Errorf("same key for another lesson = %d, want 409", rec.Code)
	}
	if n := f.count(t); n != 1 {
		t.Errorf("stored %d completions, want 1", n)
	}
}

func TestCompleteLessonConcurrentReportsAwardOnce(t *testing.T) {
	f := newCompletionFixture(t)
	const n = 6
	codes := make(chan int, n)
	var wg sync.WaitGroup
	for i := range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			codes <- f.complete(f.lessons[0].ID, fmt.Sprintf("k%d", i), greenBody).Code
		}()
	}
	wg.Wait()
	close(codes)
	for code := range codes {
		if code != nethttp.StatusCreated {
			t.Errorf("status = %d, want 201", code)
		}
	}
	awarded := f.db.Completion.Query().Where(f.mine(), completion.Awarded(true)).CountX(t.Context())
	if awarded != 1 || f.count(t) != n {
		t.Errorf("awarded %d of %d completions, want 1 of %d", awarded, f.count(t), n)
	}
}

func TestCompleteLessonConcurrentRetryReplays(t *testing.T) {
	f := newCompletionFixture(t)
	const n = 4
	codes := make(chan int, n)
	var wg sync.WaitGroup
	for range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			codes <- f.complete(f.lessons[0].ID, "same", greenBody).Code
		}()
	}
	wg.Wait()
	close(codes)
	created := 0
	for code := range codes {
		switch code {
		case nethttp.StatusCreated:
			created++
		case nethttp.StatusOK:
		default:
			t.Errorf("status = %d, want 201 or 200", code)
		}
	}
	if created != 1 || f.count(t) != 1 {
		t.Errorf("created %d, stored %d, want 1 and 1", created, f.count(t))
	}
}

func (f *completionFixture) xpEvents(t *testing.T) []*ent.XpEvent {
	t.Helper()
	return f.db.XpEvent.Query().Where(xpevent.HasUserWith(user.ID(f.user.ID))).AllX(t.Context())
}

func TestCompleteLessonAwardsXPOnFirstCompletionOnly(t *testing.T) {
	f := newCompletionFixture(t)
	first := f.lessons[0]
	decode[gen.Completion](t, f.complete(first.ID, "k1", greenBody), nethttp.StatusCreated)
	events := f.xpEvents(t)
	if len(events) != 1 || events[0].Xp != testRules.XpPerLesson {
		t.Fatalf("events after first completion = %+v, want one of %d XP", events, testRules.XpPerLesson)
	}
	if lessonID := events[0].QueryLesson().OnlyIDX(t.Context()); lessonID != first.ID {
		t.Errorf("event lesson = %d, want %d", lessonID, first.ID)
	}
	// A redo and a replayed key add nothing.
	decode[gen.Completion](t, f.complete(first.ID, "k2", greenBody), nethttp.StatusCreated)
	decode[gen.Completion](t, f.complete(first.ID, "k1", greenBody), nethttp.StatusOK)
	if n := len(f.xpEvents(t)); n != 1 {
		t.Errorf("events after redo and replay = %d, want 1", n)
	}
	// The next lesson awards again.
	decode[gen.Completion](t, f.complete(f.lessons[1].ID, "k3", greenBody), nethttp.StatusCreated)
	if n := len(f.xpEvents(t)); n != 2 {
		t.Errorf("events after second lesson = %d, want 2", n)
	}
}

func TestCompleteLessonRejectedAwardsNoXP(t *testing.T) {
	f := newCompletionFixture(t)
	if rec := f.complete(f.lessons[1].ID, "k1", greenBody); rec.Code != nethttp.StatusConflict {
		t.Fatalf("out of order = %d, want 409", rec.Code)
	}
	if rec := f.complete(f.lessons[0].ID, "k2", `{"passed":false,"tests":[]}`); rec.Code != nethttp.StatusBadRequest {
		t.Fatalf("failing result = %d, want 400", rec.Code)
	}
	if n := len(f.xpEvents(t)); n != 0 {
		t.Errorf("events = %d, want 0", n)
	}
}

func TestCompleteLessonConcurrentFirstCompletionsCreateOneXpEvent(t *testing.T) {
	f := newCompletionFixture(t)
	const n = 6
	var wg sync.WaitGroup
	for i := range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if rec := f.complete(f.lessons[0].ID, fmt.Sprintf("k%d", i), greenBody); rec.Code != nethttp.StatusCreated {
				t.Errorf("status = %d, want 201", rec.Code)
			}
		}()
	}
	wg.Wait()
	if got := len(f.xpEvents(t)); got != 1 {
		t.Errorf("events = %d, want 1", got)
	}
}

func TestXpProgressDerivesFromTheLedger(t *testing.T) {
	f := newCompletionFixture(t)
	s := http.NewServerForTest(testRules, f.db)
	total, level, into, need, err := s.XpProgress(t.Context(), f.user.ID)
	if err != nil || total != 0 || level != 1 || into != 0 || need != 100 {
		t.Fatalf("empty ledger = %d %d %d %d %v", total, level, into, need, err)
	}
	for i, l := range f.lessons {
		decode[gen.Completion](t, f.complete(l.ID, fmt.Sprintf("k%d", i), greenBody), nethttp.StatusCreated)
	}
	// 150 XP with levelXp [100, 200]: level 2, 50 into a 200 XP level.
	total, level, into, need, err = s.XpProgress(t.Context(), f.user.ID)
	if err != nil || total != 150 || level != 2 || into != 50 || need != 200 {
		t.Errorf("progress = %d %d %d %d %v", total, level, into, need, err)
	}
}

func TestCompleteLessonRecordsTheStreakDayInTheRequestTimeZone(t *testing.T) {
	tests := []struct {
		name   string
		header string
		set    bool
		zone   string
	}{
		{"missing header is UTC", "", false, "UTC"},
		{"empty header is UTC", "", true, "UTC"},
		{"invalid header is UTC", "Mars/Base", true, "UTC"},
		{"other time zone", "Pacific/Auckland", true, "Pacific/Auckland"},
		{"behind UTC", "Pacific/Honolulu", true, "Pacific/Honolulu"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newCompletionFixture(t)
			req := httptest.NewRequest(nethttp.MethodPost, fmt.Sprintf("/api/v1/lessons/%d/completions", f.lessons[0].ID), strings.NewReader(greenBody))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Authorization", "Bearer "+f.token)
			req.Header.Set("Idempotency-Key", "k1")
			if tt.set {
				req.Header.Set("X-Time-Zone", tt.header)
			}
			rec := httptest.NewRecorder()
			before := time.Now()
			f.api.ServeHTTP(rec, req)
			decode[gen.Completion](t, rec, nethttp.StatusCreated)

			loc, err := time.LoadLocation(tt.zone)
			if err != nil {
				t.Fatal(err)
			}
			y, m, d := before.In(loc).Date()
			days := f.db.StreakDay.Query().Where(streakday.HasUserWith(user.ID(f.user.ID))).AllX(t.Context())
			if len(days) != 1 || !days[0].Date.Equal(time.Date(y, m, d, 0, 0, 0, 0, time.UTC)) || days[0].Completions != 1 {
				t.Errorf("streak days = %+v, want one day %d-%d-%d with 1 completion", days, y, m, d)
			}
		})
	}
}

func TestCompleteLessonCountsCompletionsOfOneDay(t *testing.T) {
	f := newCompletionFixture(t)
	decode[gen.Completion](t, f.complete(f.lessons[0].ID, "k1", greenBody), nethttp.StatusCreated)
	decode[gen.Completion](t, f.complete(f.lessons[1].ID, "k2", greenBody), nethttp.StatusCreated)
	decode[gen.Completion](t, f.complete(f.lessons[1].ID, "k2", greenBody), nethttp.StatusOK) // replay
	days := f.db.StreakDay.Query().Where(streakday.HasUserWith(user.ID(f.user.ID))).AllX(t.Context())
	if len(days) != 1 || days[0].Completions != 2 {
		t.Errorf("streak days = %+v, want one day with 2 completions", days)
	}
}
