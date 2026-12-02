package http

import (
	"context"
	"time"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/streakday"
	"github.com/ChristophBe/loopback/backend/ent/user"
	"github.com/ChristophBe/loopback/backend/ent/xpevent"
	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
	"github.com/ChristophBe/loopback/backend/internal/gamification"
)

// GetMyStats returns the XP, level, streak and daily goal of the signed-in
// learner. Days are counted in the zone of the X-Time-Zone header, the same
// zone the StreakDay rows are recorded in.
func (s *Server) GetMyStats(ctx context.Context, req gen.GetMyStatsRequestObject) (gen.GetMyStatsResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return gen.GetMyStats401JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.Unauthorized}}, nil
	}
	total, level, xpIntoLevel, xpForLevel, err := s.XpProgress(ctx, userID)
	if err != nil {
		return nil, err
	}
	days, err := s.db.StreakDay.Query().Where(streakday.HasUserWith(user.ID(userID))).All(ctx)
	if err != nil {
		return nil, err
	}
	today := gamification.LocalDate(time.Now(), gamification.Location(zoneName(req.Params.XTimeZone)))
	dates := make([]time.Time, len(days))
	completionsToday := 0
	for i, d := range days {
		dates[i] = d.Date
		if d.Date.Format(time.DateOnly) == today.Format(time.DateOnly) {
			completionsToday = d.Completions
		}
	}
	goal := s.rules.DailyGoal(completionsToday)
	return gen.GetMyStats200JSONResponse{
		Xp:             total,
		Level:          level,
		XpIntoLevel:    xpIntoLevel,
		XpForNextLevel: xpForLevel,
		StreakDays:     gamification.Streak(dates, today),
		DailyGoal:      gen.DailyGoal{Done: goal.Done, Target: goal.Goal},
	}, nil
}

// ListMyXpEvents returns the XP ledger of the signed-in learner, newest first.
func (s *Server) ListMyXpEvents(ctx context.Context, _ gen.ListMyXpEventsRequestObject) (gen.ListMyXpEventsResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return gen.ListMyXpEvents401JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.Unauthorized}}, nil
	}
	events, err := s.db.XpEvent.Query().
		Where(xpevent.HasUserWith(user.ID(userID))).
		WithLesson().
		Order(ent.Desc(xpevent.FieldCreatedAt), ent.Desc(xpevent.FieldID)).
		All(ctx)
	if err != nil {
		return nil, err
	}
	out := make(gen.ListMyXpEvents200JSONResponse, len(events))
	for i, e := range events {
		out[i] = gen.XpEvent{Id: e.ID, LessonId: e.Edges.Lesson.ID, Xp: e.Xp, CreatedAt: e.CreatedAt}
	}
	return out, nil
}
