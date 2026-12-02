package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// XpEvent records the XP a User earned for a Lesson. The unique index on user
// and lesson awards XP once per lesson.
type XpEvent struct {
	ent.Schema
}

// Fields of the XpEvent.
func (XpEvent) Fields() []ent.Field {
	return []ent.Field{
		field.Int("xp").Positive().Immutable(),
		field.Time("created_at").Default(time.Now).Immutable(),
	}
}

// Edges of the XpEvent.
func (XpEvent) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("xp_events").Unique().Required().Immutable(),
		edge.To("lesson", Lesson.Type).Unique().Required().Immutable(),
	}
}

// Indexes of the XpEvent.
func (XpEvent) Indexes() []ent.Index {
	return []ent.Index{index.Edges("user", "lesson").Unique()}
}
