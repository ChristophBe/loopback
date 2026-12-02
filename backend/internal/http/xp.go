package http

import (
	"context"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/user"
	"github.com/ChristophBe/loopback/backend/ent/xpevent"
)

// awardXP appends the XpEvent for a first completion of lesson. The amount
// comes from the gamification rules. The unique index on user and lesson backs
// the once-per-lesson rule up.
func (s *Server) awardXP(ctx context.Context, tx *ent.Tx, userID, lessonID int) error {
	return tx.XpEvent.Create().
		SetXp(s.rules.XpPerLesson).
		SetUserID(userID).
		SetLessonID(lessonID).
		Exec(ctx)
}

// XpProgress derives the learner's total XP, level, XP toward the next level
// and XP the current level needs from the ledger sum.
func (s *Server) XpProgress(ctx context.Context, userID int) (total, level, xpIntoLevel, xpForLevel int, err error) {
	events, err := s.db.XpEvent.Query().Where(xpevent.HasUserWith(user.ID(userID))).Select(xpevent.FieldXp).Ints(ctx)
	if err != nil {
		return 0, 0, 0, 0, err
	}
	for _, xp := range events {
		total += xp
	}
	level, xpIntoLevel, xpForLevel = s.rules.Progress(total)
	return total, level, xpIntoLevel, xpForLevel, nil
}
