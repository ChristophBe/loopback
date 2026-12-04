package http

import (
	"context"
	"database/sql"
	"errors"
	"math/rand/v2"
	"time"

	"github.com/lib/pq"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/completion"
	"github.com/ChristophBe/loopback/backend/ent/course"
	"github.com/ChristophBe/loopback/backend/ent/lesson"
	"github.com/ChristophBe/loopback/backend/ent/streakday"
	"github.com/ChristophBe/loopback/backend/ent/user"
	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
	"github.com/ChristophBe/loopback/backend/internal/gamification"
)

// CompleteLesson stores a completion for a passing check result. A learner
// finishes the lessons of a course in order. Redoing a finished lesson is
// stored too, but does not award XP again.
func (s *Server) CompleteLesson(ctx context.Context, req gen.CompleteLessonRequestObject) (gen.CompleteLessonResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return gen.CompleteLesson401JSONResponse{Error: gen.Unauthorized}, nil
	}
	target, err := s.db.Lesson.Query().Where(lesson.ID(req.Id)).WithCourse().Only(ctx)
	if ent.IsNotFound(err) {
		return gen.CompleteLesson404JSONResponse{Error: gen.NotFound}, nil
	}
	if err != nil {
		return nil, err
	}
	if req.Body == nil || !req.Body.Passed {
		return gen.CompleteLesson400JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.InvalidRequest}}, nil
	}

	// Serializable isolation keeps two concurrent reports of one learner from
	// both seeing "not yet completed" and awarding XP twice. The loser fails
	// with a serialization or unique violation and runs again, which then
	// sees the winner's row.
	for attempt := 1; ; attempt++ {
		res, err := s.storeCompletion(ctx, userID, target, string(req.Params.IdempotencyKey), gamification.Location(zoneName(req.Params.XTimeZone)))
		if err != nil && attempt < maxCompletionAttempts && isRetryable(err) {
			// Back off with jitter so the losers do not collide again in lockstep.
			delay := time.Duration(rand.IntN(attempt*10+1)) * time.Millisecond //nolint:gosec // jitter, not a secret
			select {
			case <-time.After(delay):
			case <-ctx.Done():
				return nil, ctx.Err()
			}
			continue
		}
		return res, err
	}
}

const maxCompletionAttempts = 30

// isRetryable reports whether err is a Postgres serialization failure, a
// deadlock or a unique violation, all of which a concurrent request causes.
func isRetryable(err error) bool {
	var pqErr *pq.Error
	return errors.As(err, &pqErr) && (pqErr.Code == "40001" || pqErr.Code == "40P01" || pqErr.Code == "23505")
}

func (s *Server) storeCompletion(ctx context.Context, userID int, target *ent.Lesson, key string, loc *time.Location) (gen.CompleteLessonResponseObject, error) {
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	owner := completion.HasUserWith(user.ID(userID))
	// A retry with the same key returns the stored completion. The same key
	// for another lesson is a client bug.
	replay, err := tx.Completion.Query().
		Where(owner, completion.IdempotencyKey(key)).
		WithLesson().Only(ctx)
	switch {
	case err == nil:
		if replay.Edges.Lesson.ID != target.ID {
			return gen.CompleteLesson409JSONResponse{Error: gen.Conflict}, nil
		}
		return gen.CompleteLesson200JSONResponse(toCompletion(replay)), nil
	case !ent.IsNotFound(err):
		return nil, err
	}

	redo, err := tx.Completion.Query().Where(owner, completion.HasLessonWith(lesson.ID(target.ID))).Exist(ctx)
	if err != nil {
		return nil, err
	}
	if !redo {
		blocked, err := previousLessonOpen(ctx, tx, userID, target)
		if err != nil {
			return nil, err
		}
		if blocked {
			return gen.CompleteLesson409JSONResponse{Error: gen.Conflict}, nil
		}
	}

	created, err := tx.Completion.Create().
		SetIdempotencyKey(key).
		SetAwarded(!redo).
		SetUserID(userID).
		SetLessonID(target.ID).
		Save(ctx)
	if err != nil {
		return nil, err
	}
	if !redo {
		if err := s.awardXP(ctx, tx, userID, target.ID); err != nil {
			return nil, err
		}
	}
	if err := recordStreakDay(ctx, tx, userID, gamification.LocalDate(created.CreatedAt, loc)); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	created.Edges.Lesson = target
	return gen.CompleteLesson201JSONResponse(toCompletion(created)), nil
}

// previousLessonOpen reports whether the lesson before target in its course
// exists and the user has not completed it.
func previousLessonOpen(ctx context.Context, tx *ent.Tx, userID int, target *ent.Lesson) (bool, error) {
	prev, err := tx.Lesson.Query().
		Where(lesson.HasCourseWith(course.ID(target.Edges.Course.ID)), lesson.OrderLT(target.Order)).
		Order(ent.Desc(lesson.FieldOrder)).
		First(ctx)
	if ent.IsNotFound(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	done, err := tx.Completion.Query().
		Where(completion.HasUserWith(user.ID(userID)), completion.HasLessonWith(lesson.ID(prev.ID))).
		Exist(ctx)
	return !done, err
}

func toCompletion(c *ent.Completion) gen.Completion {
	// Postgres keeps microseconds, so round here to make the 201 and a replayed 200 carry the same time.
	return gen.Completion{LessonId: c.Edges.Lesson.ID, CompletedAt: c.CreatedAt.Round(time.Microsecond)}
}

func zoneName(header *gen.TimeZone) string {
	if header == nil {
		return ""
	}
	return *header
}

// recordStreakDay counts one more completion on the learner's local date.
func recordStreakDay(ctx context.Context, tx *ent.Tx, userID int, day time.Time) error {
	n, err := tx.StreakDay.Update().
		Where(streakday.Date(day), streakday.HasUserWith(user.ID(userID))).
		AddCompletions(1).Save(ctx)
	if err != nil || n > 0 {
		return err
	}
	return tx.StreakDay.Create().SetDate(day).SetUserID(userID).Exec(ctx)
}
