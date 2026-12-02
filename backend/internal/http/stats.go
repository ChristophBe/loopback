package http

import (
	"context"

	"github.com/labstack/echo/v4"

	"github.com/ChristophBe/loopback/backend/gen"
)

// GetMyStats is not implemented yet.
func (s *Server) GetMyStats(context.Context, gen.GetMyStatsRequestObject) (gen.GetMyStatsResponseObject, error) {
	return nil, echo.ErrNotImplemented
}

// ListMyXpEvents is not implemented yet.
func (s *Server) ListMyXpEvents(context.Context, gen.ListMyXpEventsRequestObject) (gen.ListMyXpEventsResponseObject, error) {
	return nil, echo.ErrNotImplemented
}
