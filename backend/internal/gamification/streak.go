package gamification

import (
	"time"
	_ "time/tzdata" // the distroless image has no zoneinfo, so embed the IANA database
)

// Location returns the time zone for an X-Time-Zone header value. A missing
// or invalid IANA name means UTC.
func Location(name string) *time.Location {
	if name == "" || name == "Local" {
		return time.UTC
	}
	loc, err := time.LoadLocation(name)
	if err != nil {
		return time.UTC
	}
	return loc
}

// LocalDate returns the calendar date of t in loc as midnight UTC, the form
// the StreakDay date is stored in.
func LocalDate(t time.Time, loc *time.Location) time.Time {
	y, m, d := t.In(loc).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// Streak counts the consecutive days with a completion that end today or
// yesterday. days are dates as returned by LocalDate, in any order and with
// duplicates allowed. A streak whose last day is older than yesterday is
// broken and counts 0.
func Streak(days []time.Time, today time.Time) int {
	have := make(map[string]bool, len(days))
	for _, d := range days {
		have[key(d)] = true
	}
	day := today
	if !have[key(day)] {
		day = day.AddDate(0, 0, -1)
	}
	n := 0
	for have[key(day)] {
		n++
		day = day.AddDate(0, 0, -1)
	}
	return n
}

// key identifies a date regardless of the Location a database driver attached.
func key(d time.Time) string { return d.Format(time.DateOnly) }

// DailyGoal is the state of the daily goal.
type DailyGoal struct {
	Done int
	Goal int
	Met  bool
}

// DailyGoal compares the completions of today with the daily goal.
func (r Rules) DailyGoal(completionsToday int) DailyGoal {
	return DailyGoal{Done: completionsToday, Goal: r.DailyGoalLessons, Met: completionsToday >= r.DailyGoalLessons}
}
