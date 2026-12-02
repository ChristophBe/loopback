package http

import (
	"context"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/completion"
	"github.com/ChristophBe/loopback/backend/ent/course"
	"github.com/ChristophBe/loopback/backend/ent/lesson"
	"github.com/ChristophBe/loopback/backend/ent/user"
	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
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

	tx, err := s.db.Tx(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	owner := completion.HasUserWith(user.ID(userID))
	// A retry with the same key returns the stored completion. The same key
	// for another lesson is a client bug.
	replay, err := tx.Completion.Query().
		Where(owner, completion.IdempotencyKey(string(req.Params.IdempotencyKey))).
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
		SetIdempotencyKey(string(req.Params.IdempotencyKey)).
		SetAwarded(!redo).
		SetUserID(userID).
		SetLessonID(target.ID).
		Save(ctx)
	if err != nil {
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
	return gen.Completion{LessonId: c.Edges.Lesson.ID, CompletedAt: c.CreatedAt}
}
