package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

// Attempt is one try of a User at an Exercise. The result is the
// exercise-type-specific outcome, such as the answers of a quiz.
type Attempt struct {
	ent.Schema
}

// Fields of the Attempt.
func (Attempt) Fields() []ent.Field {
	return []ent.Field{
		field.JSON("result", map[string]any{}),
		field.Time("created_at").Default(time.Now).Immutable(),
	}
}

// Edges of the Attempt.
func (Attempt) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("attempts").Unique().Required(),
		edge.To("exercise", Exercise.Type).Unique().Required(),
	}
}
