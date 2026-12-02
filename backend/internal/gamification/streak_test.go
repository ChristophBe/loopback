package gamification_test

import (
	"testing"
	"time"

	"github.com/ChristophBe/loopback/backend/internal/gamification"
)

func date(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 0, 0, 0, 0, time.UTC) }

func TestLocalDate(t *testing.T) {
	tests := []struct {
		name   string
		at     time.Time
		header string
		want   time.Time
	}{
		{"just before midnight UTC", time.Date(2026, 3, 1, 23, 59, 59, 0, time.UTC), "", date(2026, 3, 1)},
		{"midnight UTC starts the next day", time.Date(2026, 3, 2, 0, 0, 0, 0, time.UTC), "", date(2026, 3, 2)},
		{"ahead of UTC is already tomorrow", time.Date(2026, 3, 1, 23, 30, 0, 0, time.UTC), "Europe/Berlin", date(2026, 3, 2)},
		{"behind UTC is still yesterday", time.Date(2026, 3, 2, 3, 0, 0, 0, time.UTC), "America/New_York", date(2026, 3, 1)},
		{"invalid name means UTC", time.Date(2026, 3, 1, 23, 30, 0, 0, time.UTC), "Mars/Base", date(2026, 3, 1)},
		{"Local means UTC", time.Date(2026, 3, 1, 23, 30, 0, 0, time.UTC), "Local", date(2026, 3, 1)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := gamification.LocalDate(tt.at, gamification.Location(tt.header)); !got.Equal(tt.want) {
				t.Errorf("LocalDate = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestStreak(t *testing.T) {
	today := date(2026, 3, 10)
	tests := []struct {
		name string
		days []time.Time
		want int
	}{
		{"no days", nil, 0},
		{"today only", []time.Time{today}, 1},
		{"yesterday only keeps the streak", []time.Time{date(2026, 3, 9)}, 1},
		{"consecutive days to today", []time.Time{today, date(2026, 3, 9), date(2026, 3, 8)}, 3},
		{"consecutive days to yesterday", []time.Time{date(2026, 3, 9), date(2026, 3, 8)}, 2},
		{"missed day breaks the streak", []time.Time{date(2026, 3, 8), date(2026, 3, 7)}, 0},
		{"gap ends the run", []time.Time{today, date(2026, 3, 8), date(2026, 3, 7)}, 1},
		{"unordered with duplicates", []time.Time{date(2026, 3, 8), today, date(2026, 3, 9), today}, 3},
		{"month boundary", []time.Time{date(2026, 3, 1), date(2026, 2, 28), date(2026, 2, 27)}, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := gamification.Streak(tt.days, today); got != tt.want {
				t.Errorf("Streak = %d, want %d", got, tt.want)
			}
		})
	}
	t.Run("across a month boundary", func(t *testing.T) {
		got := gamification.Streak([]time.Time{date(2026, 3, 1), date(2026, 2, 28), date(2026, 2, 27)}, date(2026, 3, 1))
		if got != 3 {
			t.Errorf("Streak = %d, want 3", got)
		}
	})
}

func TestStreakInTimeZone(t *testing.T) {
	// 23:30 UTC on 1 March is already 2 March in Berlin, so a learner there
	// who completed on 28 Feb and 1 March (local) keeps a streak on 2 March.
	loc := gamification.Location("Europe/Berlin")
	at := time.Date(2026, 3, 1, 23, 30, 0, 0, time.UTC)
	days := []time.Time{date(2026, 3, 1), gamification.LocalDate(at, loc)}
	if got := gamification.Streak(days, gamification.LocalDate(at, loc)); got != 2 {
		t.Errorf("Streak = %d, want 2", got)
	}
}

func TestDailyGoal(t *testing.T) {
	r := gamification.Rules{DailyGoalLessons: 2}
	for done, met := range map[int]bool{0: false, 1: false, 2: true, 3: true} {
		if got := r.DailyGoal(done); got.Met != met || got.Done != done || got.Goal != 2 {
			t.Errorf("DailyGoal(%d) = %+v, want met %v", done, got, met)
		}
	}
}
