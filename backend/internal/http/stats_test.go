package http_test

import (
	"encoding/json"
	"fmt"
	nethttp "net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/gamification"
)

func (f *completionFixture) get(path, zone string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(nethttp.MethodGet, path, nil)
	req.Header.Set("Authorization", "Bearer "+f.token)
	if zone != "" {
		req.Header.Set("X-Time-Zone", zone)
	}
	rec := httptest.NewRecorder()
	f.api.ServeHTTP(rec, req)
	return rec
}

func (f *completionFixture) addStreakDay(t *testing.T, date time.Time, completions int) {
	f.db.StreakDay.Create().SetDate(date).SetCompletions(completions).SetUser(f.user).SaveX(t.Context())
}

func TestGetMyStatsWithoutCompletions(t *testing.T) {
	f := newCompletionFixture(t)
	got := decode[gen.Stats](t, f.get("/api/v1/me/stats", ""), nethttp.StatusOK)
	want := gen.Stats{Xp: 0, Level: 1, XpIntoLevel: 0, XpForNextLevel: 100, StreakDays: 0, DailyGoal: gen.DailyGoal{Done: 0, Target: 1}}
	if got != want {
		t.Errorf("stats = %+v, want %+v", got, want)
	}
}

func TestGetMyStatsAfterCompletions(t *testing.T) {
	f := newCompletionFixture(t)
	for i, l := range f.lessons {
		decode[gen.Completion](t, f.complete(l.ID, fmt.Sprintf("k%d", i), greenBody), nethttp.StatusCreated)
	}
	// 150 XP with levelXp [100, 200]: level 2, 50 into a 200 XP level.
	got := decode[gen.Stats](t, f.get("/api/v1/me/stats", ""), nethttp.StatusOK)
	want := gen.Stats{Xp: 150, Level: 2, XpIntoLevel: 50, XpForNextLevel: 200, StreakDays: 1, DailyGoal: gen.DailyGoal{Done: 3, Target: 1}}
	if got != want {
		t.Errorf("stats = %+v, want %+v", got, want)
	}
}

func TestGetMyStatsStreak(t *testing.T) {
	today := gamification.LocalDate(time.Now(), time.UTC)
	tests := []struct {
		name string
		ago  []int // days before today with a completion
		want int
	}{
		{"ends yesterday", []int{1, 2}, 2},
		{"includes today", []int{0, 1, 2}, 3},
		{"gap breaks it", []int{3, 4}, 0},
		{"older days after a gap do not count", []int{0, 2, 3}, 1},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newCompletionFixture(t)
			for _, a := range tt.ago {
				f.addStreakDay(t, today.AddDate(0, 0, -a), 1)
			}
			got := decode[gen.Stats](t, f.get("/api/v1/me/stats", ""), nethttp.StatusOK)
			if got.StreakDays != tt.want {
				t.Errorf("streakDays = %d, want %d", got.StreakDays, tt.want)
			}
		})
	}
}

// A completion is recorded on the local date of the learner, so the stats have
// to read the day in the same zone.
func TestGetMyStatsCountsDaysInTheRequestTimeZone(t *testing.T) {
	f := newCompletionFixture(t)
	f.completeIn(t, "Pacific/Kiritimati") // UTC+14

	same := decode[gen.Stats](t, f.get("/api/v1/me/stats", "Pacific/Kiritimati"), nethttp.StatusOK)
	if same.StreakDays != 1 || same.DailyGoal.Done != 1 {
		t.Errorf("same zone = %+v, want streak 1 and 1 done", same)
	}
	// UTC-11 is at least a day behind, so the recorded day is still ahead.
	behind := decode[gen.Stats](t, f.get("/api/v1/me/stats", "Pacific/Pago_Pago"), nethttp.StatusOK)
	if behind.StreakDays != 0 || behind.DailyGoal.Done != 0 {
		t.Errorf("zone behind = %+v, want streak 0 and 0 done", behind)
	}
	invalid := decode[gen.Stats](t, f.get("/api/v1/me/stats", "Mars/Base"), nethttp.StatusOK)
	utc := decode[gen.Stats](t, f.get("/api/v1/me/stats", "UTC"), nethttp.StatusOK)
	if invalid != utc {
		t.Errorf("invalid zone = %+v, want the UTC stats %+v", invalid, utc)
	}
}

func (f *completionFixture) completeIn(t *testing.T, zone string) {
	t.Helper()
	req := httptest.NewRequest(nethttp.MethodPost, fmt.Sprintf("/api/v1/lessons/%d/completions", f.lessons[0].ID), strings.NewReader(greenBody))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+f.token)
	req.Header.Set("Idempotency-Key", "tz")
	req.Header.Set("X-Time-Zone", zone)
	rec := httptest.NewRecorder()
	f.api.ServeHTTP(rec, req)
	decode[gen.Completion](t, rec, nethttp.StatusCreated)
}

func TestListMyXpEventsWithoutCompletions(t *testing.T) {
	f := newCompletionFixture(t)
	rec := f.get("/api/v1/me/xp-events", "")
	if rec.Code != nethttp.StatusOK || rec.Body.String() != "[]\n" {
		t.Errorf("response = %d %q, want 200 and []", rec.Code, rec.Body.String())
	}
}

func TestListMyXpEventsNewestFirstAndOwnOnly(t *testing.T) {
	f := newCompletionFixture(t)
	for i, l := range f.lessons {
		decode[gen.Completion](t, f.complete(l.ID, fmt.Sprintf("k%d", i), greenBody), nethttp.StatusCreated)
	}
	decode[gen.Completion](t, f.complete(f.lessons[0].ID, "redo", greenBody), nethttp.StatusCreated) // no XP
	// Another learner's event must not show up.
	other := f.db.User.Create().SetEmail(fmt.Sprintf("o%d@example.com", time.Now().UnixNano())).SaveX(t.Context())
	f.db.XpEvent.Create().SetXp(50).SetUser(other).SetLesson(f.other).SaveX(t.Context())

	var got []gen.XpEvent
	if err := json.Unmarshal(f.get("/api/v1/me/xp-events", "").Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got) != 3 {
		t.Fatalf("events = %+v, want 3", got)
	}
	for i, wantLesson := range []int{f.lessons[2].ID, f.lessons[1].ID, f.lessons[0].ID} {
		if got[i].LessonId != wantLesson || got[i].Xp != 50 {
			t.Errorf("event %d = %+v, want lesson %d with 50 XP", i, got[i], wantLesson)
		}
	}
}
