package http

import (
	"context"

	"github.com/labstack/echo/v4"

	"github.com/ChristophBe/loopback/backend/gen"
)

// CreateExerciseAttempt is not implemented yet.
func (s *Server) CreateExerciseAttempt(context.Context, gen.CreateExerciseAttemptRequestObject) (gen.CreateExerciseAttemptResponseObject, error) {
	return nil, echo.ErrNotImplemented
}
