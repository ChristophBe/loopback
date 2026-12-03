package http

import (
	"context"
	"time"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
)

// CreateExerciseAttempt stores the answers of the signed-in learner as a new
// attempt. Attempts are not idempotent and the server does not score them.
func (s *Server) CreateExerciseAttempt(ctx context.Context, req gen.CreateExerciseAttemptRequestObject) (gen.CreateExerciseAttemptResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return gen.CreateExerciseAttempt401JSONResponse{Error: gen.Unauthorized}, nil
	}
	if req.Body == nil || req.Body.Answers == nil {
		return gen.CreateExerciseAttempt400JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.InvalidRequest}}, nil
	}
	created, err := s.db.Attempt.Create().
		SetResult(req.Body.Answers).
		SetUserID(userID).
		SetExerciseID(req.Id).
		Save(ctx)
	// The foreign key rejects an exercise that does not exist or was deleted
	// by a content re-sync, so no separate existence check is needed.
	if ent.IsConstraintError(err) {
		return gen.CreateExerciseAttempt404JSONResponse{Error: gen.NotFound}, nil
	}
	if err != nil {
		return nil, err
	}
	return gen.CreateExerciseAttempt201JSONResponse{
		Id:         created.ID,
		ExerciseId: req.Id,
		// Postgres keeps microseconds, so round to match what a read returns.
		CreatedAt: created.CreatedAt.Round(time.Microsecond),
	}, nil
}
