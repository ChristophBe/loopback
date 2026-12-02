package http

import (
	"context"
	"slices"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/completion"
	"github.com/ChristophBe/loopback/backend/ent/course"
	"github.com/ChristophBe/loopback/backend/ent/lesson"
	"github.com/ChristophBe/loopback/backend/ent/user"
	"github.com/ChristophBe/loopback/backend/gen"
	"github.com/ChristophBe/loopback/backend/internal/auth"
)

// GetMe returns the signed-in learner.
func (s *Server) GetMe(ctx context.Context, _ gen.GetMeRequestObject) (gen.GetMeResponseObject, error) {
	id, ok := auth.UserID(ctx)
	if !ok {
		return gen.GetMe401JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.Unauthorized}}, nil
	}
	u, err := s.db.User.Get(ctx, id)
	if ent.IsNotFound(err) {
		// A valid token of a deleted account.
		return gen.GetMe401JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.Unauthorized}}, nil
	}
	if err != nil {
		return nil, err
	}
	return gen.GetMe200JSONResponse{Id: u.ID, Email: openapi_types.Email(u.Email)}, nil
}

// GetMyProgress returns the position of the signed-in learner in every course
// and the ids of the lessons they finished. The next lesson of a course is its
// first lesson on the path that the learner has not completed.
func (s *Server) GetMyProgress(ctx context.Context, _ gen.GetMyProgressRequestObject) (gen.GetMyProgressResponseObject, error) {
	id, ok := auth.UserID(ctx)
	if !ok {
		return gen.GetMyProgress401JSONResponse{ErrorJSONResponse: gen.ErrorJSONResponse{Error: gen.Unauthorized}}, nil
	}
	finished, err := s.db.Completion.Query().
		Where(completion.HasUserWith(user.ID(id))).
		QueryLesson().Select(lesson.FieldID).Ints(ctx)
	if err != nil {
		return nil, err
	}
	done := make(map[int]bool, len(finished))
	for _, lid := range finished {
		done[lid] = true
	}
	courses, err := s.db.Course.Query().
		WithLessons(func(q *ent.LessonQuery) {
			q.Select(lesson.FieldID, lesson.FieldOrder).Order(ent.Asc(lesson.FieldOrder))
		}).
		Order(ent.Asc(course.FieldLanguage), ent.Asc(course.FieldProject), ent.Asc(course.FieldID)).
		All(ctx)
	if err != nil {
		return nil, err
	}

	out := gen.GetMyProgress200JSONResponse{
		Courses:            make([]gen.CourseProgress, len(courses)),
		CompletedLessonIds: make([]int, 0, len(done)),
	}
	for lid := range done {
		out.CompletedLessonIds = append(out.CompletedLessonIds, lid)
	}
	slices.Sort(out.CompletedLessonIds)
	for i, c := range courses {
		p := gen.CourseProgress{CourseId: c.ID, TotalLessons: len(c.Edges.Lessons)}
		for _, l := range c.Edges.Lessons {
			switch {
			case done[l.ID]:
				p.CompletedLessons++
			case p.NextLessonId == nil:
				next := l.ID
				p.NextLessonId = &next
			}
		}
		out.Courses[i] = p
	}
	return out, nil
}
