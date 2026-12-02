package http

import (
	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/internal/gamification"
)

// NewServerForTest returns a Server without the router, for calling its
// methods directly.
func NewServerForTest(rules gamification.Rules, db *ent.Client) *Server {
	return &Server{rules: rules, db: db}
}
