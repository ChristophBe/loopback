package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/dialect"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// StreakDay counts the lessons a User completed on one local calendar day.
type StreakDay struct {
	ent.Schema
}

// Fields of the StreakDay.
func (StreakDay) Fields() []ent.Field {
	return []ent.Field{
		// date is the learner's local calendar date, stored without a time zone.
		// Callers pass midnight UTC of that date, so the zone never shifts it.
		field.Time("date").Immutable().SchemaType(map[string]string{dialect.Postgres: "date"}),
		field.Int("completions").Positive().Default(1),
	}
}

// Edges of the StreakDay.
func (StreakDay) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("streak_days").Unique().Required().Immutable(),
	}
}

// Indexes of the StreakDay.
func (StreakDay) Indexes() []ent.Index {
	return []ent.Index{index.Fields("date").Edges("user").Unique()}
}
