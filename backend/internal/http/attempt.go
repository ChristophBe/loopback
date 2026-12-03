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
	exercise, err := s.db.Exercise.Get(ctx, req.Id)
	if ent.IsNotFound(err) {
		return gen.CreateExerciseAttempt404JSONResponse{Error: gen.NotFound}, nil
	}
	if err != nil {
		return nil, err
	}
	if req.Body == nil || req.Body.Answers == nil {
		return gen.CreateExerciseAttempt400JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.InvalidRequest}}, nil
	}
	created, err := s.db.Attempt.Create().
		SetResult(req.Body.Answers).
		SetUserID(userID).
		SetExerciseID(exercise.ID).
		Save(ctx)
	if err != nil {
		return nil, err
	}
	return gen.CreateExerciseAttempt201JSONResponse{
		Id:         created.ID,
		ExerciseId: exercise.ID,
		// Postgres keeps microseconds, so round to match what a read returns.
		CreatedAt: created.CreatedAt.Round(time.Microsecond),
	}, nil
}
