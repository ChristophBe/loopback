package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// Completion records that a User reported a passing check for a Lesson. The
// idempotency key makes a repeated report from the plugin a no-op.
type Completion struct {
	ent.Schema
}

// Fields of the Completion.
func (Completion) Fields() []ent.Field {
	return []ent.Field{
		field.String("idempotency_key").NotEmpty().Immutable(),
		// awarded is true when this completion granted XP, so a repeated
		// lesson completion does not grant XP twice.
		field.Bool("awarded").Default(false),
		field.Time("created_at").Default(time.Now).Immutable(),
	}
}

// Edges of the Completion.
func (Completion) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("completions").Unique().Required(),
		edge.To("lesson", Lesson.Type).Unique().Required(),
	}
}

// Indexes of the Completion.
func (Completion) Indexes() []ent.Index {
	return []ent.Index{index.Fields("idempotency_key").Edges("user").Unique()}
}
