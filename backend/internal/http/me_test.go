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
	"github.com/ChristophBe/loopback/backend/ent/enttest"
	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
	"github.com/ChristophBe/loopback/backend/internal/gamification"
	"github.com/ChristophBe/loopback/backend/internal/http"
)

type meFixture struct {
	api     nethttp.Handler
	db      *ent.Client
	svc     *auth.Service
	user    *ent.User
	course  *ent.Course
	lessons []*ent.Lesson // in path order
	empty   *ent.Course   // a course without lessons
}

func newMeFixture(t *testing.T) *meFixture {
	t.Helper()
	db := enttest.Open(t, "postgres", testDatabaseURL(t))
	t.Cleanup(func() { _ = db.Close() })
	svc, err := auth.New(db, auth.Config{Secret: []byte(strings.Repeat("s", 32)), AccessTTL: time.Minute, RefreshTTL: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	log := logrus.New()
	log.SetOutput(io.Discard)
	api, err := http.New("test", gamification.Rules{}, log, svc, db)
	if err != nil {
		t.Fatal(err)
	}

	ctx := t.Context()
	n := time.Now().UnixNano()
	f := &meFixture{api: api, db: db, svc: svc}
	f.user = db.User.Create().SetEmail(fmt.Sprintf("me%d@example.com", n)).SaveX(ctx)
	f.course = db.Course.Create().SetLanguage("go").SetProject(fmt.Sprintf("p%d", n)).SetTitle("Course").SaveX(ctx)
	f.empty = db.Course.Create().SetLanguage("rust").SetProject(fmt.Sprintf("p%d", n)).SetTitle("Empty").SaveX(ctx)
	for i := 1; i <= 3; i++ {
		f.lessons = append(f.lessons, db.Lesson.Create().SetCourse(f.course).SetSlug(fmt.Sprintf("l%d", i)).
			SetOrder(i).SetTitle("L").SetMinutes(5).SetXp(50).SaveX(ctx))
	}
	return f
}

func (f *meFixture) complete(t *testing.T, u *ent.User, l *ent.Lesson, key string) {
	t.Helper()
	f.db.Completion.Create().SetUser(u).SetLesson(l).SetIdempotencyKey(key).SaveX(t.Context())
}

func (f *meFixture) get(t *testing.T, path string, userID int) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(nethttp.MethodGet, "/api/v1"+path, nil)
	if userID != 0 {
		token, _, err := f.svc.IssueAccessToken(userID)
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	f.api.ServeHTTP(rec, req)
	return rec
}

func (f *meFixture) progress(t *testing.T, u *ent.User) (gen.Progress, map[int]gen.CourseProgress) {
	t.Helper()
	p := decode[gen.Progress](t, f.get(t, "/me/progress", u.ID), nethttp.StatusOK)
	byCourse := map[int]gen.CourseProgress{}
	for _, c := range p.Courses {
		byCourse[c.CourseId] = c
	}
	return p, byCourse
}

func TestMeRequiresToken(t *testing.T) {
	f := newMeFixture(t)
	for _, path := range []string{"/me", "/me/progress"} {
		if rec := f.get(t, path, 0); rec.Code != nethttp.StatusUnauthorized {
			t.Errorf("%s status = %d, want 401", path, rec.Code)
		}
	}
}

func TestGetMe(t *testing.T) {
	f := newMeFixture(t)
	got := decode[gen.Me](t, f.get(t, "/me", f.user.ID), nethttp.StatusOK)
	if got.Id != f.user.ID || string(got.Email) != f.user.Email {
		t.Errorf("me = %+v, want id %d email %s", got, f.user.ID, f.user.Email)
	}
}

func TestGetMeDeletedUser(t *testing.T) {
	f := newMeFixture(t)
	f.db.User.DeleteOneID(f.user.ID).ExecX(t.Context())
	if rec := f.get(t, "/me", f.user.ID); rec.Code != nethttp.StatusUnauthorized {
		t.Errorf("status = %d, want 401", rec.Code)
	}
}

func TestProgressWithoutCompletionsStartsAtFirstLesson(t *testing.T) {
	f := newMeFixture(t)
	p, byCourse := f.progress(t, f.user)
	if p.CompletedLessonIds == nil || len(p.CompletedLessonIds) != 0 {
		t.Errorf("completedLessonIds = %v, want empty", p.CompletedLessonIds)
	}
	c, ok := byCourse[f.course.ID]
	if !ok || c.NextLessonId == nil || *c.NextLessonId != f.lessons[0].ID || c.CompletedLessons != 0 || c.TotalLessons != 3 {
		t.Errorf("course progress = %+v, found %v, want next %d", c, ok, f.lessons[0].ID)
	}
	// A course without lessons has no next lesson.
	e := byCourse[f.empty.ID]
	if e.NextLessonId != nil || e.TotalLessons != 0 {
		t.Errorf("empty course progress = %+v", e)
	}
}

func TestProgressAfterCompletions(t *testing.T) {
	f := newMeFixture(t)
	// A repeated completion of one lesson counts once.
	f.complete(t, f.user, f.lessons[0], "k1")
	f.complete(t, f.user, f.lessons[0], "k2")
	f.complete(t, f.user, f.lessons[1], "k3")
	// Another learner's completion does not count.
	other := f.db.User.Create().SetEmail("other" + f.user.Email).SaveX(t.Context())
	f.complete(t, other, f.lessons[2], "k4")

	p, byCourse := f.progress(t, f.user)
	want := []int{f.lessons[0].ID, f.lessons[1].ID}
	if len(p.CompletedLessonIds) != 2 || p.CompletedLessonIds[0] != want[0] || p.CompletedLessonIds[1] != want[1] {
		t.Errorf("completedLessonIds = %v, want %v", p.CompletedLessonIds, want)
	}
	c := byCourse[f.course.ID]
	if c.NextLessonId == nil || *c.NextLessonId != f.lessons[2].ID || c.CompletedLessons != 2 || c.TotalLessons != 3 {
		t.Errorf("course progress = %+v, want next %d", c, f.lessons[2].ID)
	}
}

func TestProgressNextLessonSkipsGaps(t *testing.T) {
	f := newMeFixture(t)
	f.complete(t, f.user, f.lessons[1], "k1")
	_, byCourse := f.progress(t, f.user)
	if c := byCourse[f.course.ID]; c.NextLessonId == nil || *c.NextLessonId != f.lessons[0].ID {
		t.Errorf("next = %v, want first unfinished lesson %d", c.NextLessonId, f.lessons[0].ID)
	}
}

func TestProgressFinishedCourse(t *testing.T) {
	f := newMeFixture(t)
	for i, l := range f.lessons {
		f.complete(t, f.user, l, fmt.Sprintf("k%d", i))
	}
	_, byCourse := f.progress(t, f.user)
	if c := byCourse[f.course.ID]; c.NextLessonId != nil || c.CompletedLessons != 3 {
		t.Errorf("course progress = %+v, want finished", c)
	}
}
