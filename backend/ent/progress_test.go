package ent_test

import (
	"context"
	"testing"

	_ "github.com/lib/pq"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/attempt"
	"github.com/ChristophBe/loopback/backend/ent/completion"
	"github.com/ChristophBe/loopback/backend/ent/course"
	"github.com/ChristophBe/loopback/backend/ent/enttest"
	"github.com/ChristophBe/loopback/backend/ent/exercise"
)

// progressFixture creates a course with one lesson and one exercise under a
// project name that is unique per run.
func progressFixture(ctx context.Context, t *testing.T, client *ent.Client) (*ent.Lesson, *ent.Exercise) {
	t.Helper()
	c := client.Course.Create().SetLanguage(course.LanguageGo).SetProject(uniq(t, "project")).SetTitle("Progress").SaveX(ctx)
	l := client.Lesson.Create().SetSlug("01-hello").SetOrder(1).SetTitle("Hello").SetMinutes(5).SetXp(10).SetCourse(c).SaveX(ctx)
	e := client.Exercise.Create().SetSlug("quiz").SetType(exercise.TypeQuiz).SetTitle("Quiz").
		SetPayload(map[string]any{}).SetCourse(c).SaveX(ctx)
	return l, e
}

func TestCompletion(t *testing.T) {
	client := enttest.Open(t, "postgres", testDatabaseURL(t))
	t.Cleanup(func() { _ = client.Close() })
	ctx := context.Background()

	l, _ := progressFixture(ctx, t, client)
	u := client.User.Create().SetEmail(uniq(t, "completion") + "@example.com").SaveX(ctx)
	other := client.User.Create().SetEmail(uniq(t, "other") + "@example.com").SaveX(ctx)
	key := uniq(t, "key")

	first := client.Completion.Create().SetIdempotencyKey(key).SetUser(u).SetLesson(l).SaveX(ctx)
	if first.Awarded {
		t.Error("awarded must default to false")
	}
	if first.CreatedAt.IsZero() {
		t.Error("created_at must default to now")
	}

	if _, err := client.Completion.Create().SetIdempotencyKey(key).SetUser(u).SetLesson(l).Save(ctx); !ent.IsConstraintError(err) {
		t.Errorf("duplicate (user, idempotency key): err = %v, want a constraint error", err)
	}
	// The key is scoped to the user, and a user may use a new key.
	client.Completion.Create().SetIdempotencyKey(key).SetUser(other).SetLesson(l).SetAwarded(true).SaveX(ctx)
	client.Completion.Create().SetIdempotencyKey(key + "-2").SetUser(u).SetLesson(l).SaveX(ctx)

	if _, err := client.Completion.Create().SetIdempotencyKey(key + "-3").SetLesson(l).Save(ctx); err == nil {
		t.Error("want an error for a completion without a user")
	}
	if _, err := client.Completion.Create().SetIdempotencyKey(key + "-3").SetUser(u).Save(ctx); err == nil {
		t.Error("want an error for a completion without a lesson")
	}

	got := client.Completion.Query().Where(completion.IdempotencyKey(key)).WithUser().WithLesson().AllX(ctx)
	if len(got) != 2 {
		t.Fatalf("completions with the key = %d, want 2", len(got))
	}
	if n := u.QueryCompletions().CountX(ctx); n != 2 {
		t.Errorf("user completions = %d, want 2", n)
	}
	if id := first.QueryLesson().OnlyIDX(ctx); id != l.ID {
		t.Errorf("completion lesson = %d, want %d", id, l.ID)
	}
	if id := first.QueryUser().OnlyIDX(ctx); id != u.ID {
		t.Errorf("completion user = %d, want %d", id, u.ID)
	}

	client.User.DeleteOne(u).ExecX(ctx)
	if n := client.Completion.Query().Where(completion.IdempotencyKey(key + "-2")).CountX(ctx); n != 0 {
		t.Errorf("completions after deleting the user = %d, want 0", n)
	}
	// Tidy up so the shared test database does not accumulate users.
	client.User.DeleteOne(other).ExecX(ctx)
}

func TestAttempt(t *testing.T) {
	client := enttest.Open(t, "postgres", testDatabaseURL(t))
	t.Cleanup(func() { _ = client.Close() })
	ctx := context.Background()

	_, e := progressFixture(ctx, t, client)
	u := client.User.Create().SetEmail(uniq(t, "attempt") + "@example.com").SaveX(ctx)

	a := client.Attempt.Create().SetResult(map[string]any{"score": 2.0, "answers": []any{"a", "b"}}).SetUser(u).SetExercise(e).SaveX(ctx)
	client.Attempt.Create().SetResult(map[string]any{"score": 3.0}).SetUser(u).SetExercise(e).SaveX(ctx)

	got := client.Attempt.GetX(ctx, a.ID)
	if got.Result["score"] != 2.0 || len(got.Result["answers"].([]any)) != 2 {
		t.Errorf("result = %v", got.Result)
	}
	if got.CreatedAt.IsZero() {
		t.Error("created_at must default to now")
	}
	if n := u.QueryAttempts().CountX(ctx); n != 2 {
		t.Errorf("user attempts = %d, want 2 (attempts are not unique per exercise)", n)
	}
	if id := a.QueryExercise().OnlyIDX(ctx); id != e.ID {
		t.Errorf("attempt exercise = %d, want %d", id, e.ID)
	}
	if id := a.QueryUser().OnlyIDX(ctx); id != u.ID {
		t.Errorf("attempt user = %d, want %d", id, u.ID)
	}
	if _, err := client.Attempt.Create().SetResult(map[string]any{}).SetExercise(e).Save(ctx); err == nil {
		t.Error("want an error for an attempt without a user")
	}
	if _, err := client.Attempt.Create().SetResult(map[string]any{}).SetUser(u).Save(ctx); err == nil {
		t.Error("want an error for an attempt without an exercise")
	}

	client.User.DeleteOne(u).ExecX(ctx)
	if n := client.Attempt.Query().Where(attempt.HasExerciseWith(exercise.ID(e.ID))).CountX(ctx); n != 0 {
		t.Errorf("attempts after deleting the user = %d, want 0", n)
	}
}
