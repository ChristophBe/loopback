-- Lesson completions per lesson and the number of distinct learners.
SELECT c.language::text AS language,
       c.project,
       l."order" AS lesson_order,
       l.slug AS lesson,
       count(*) AS completions,
       count(DISTINCT k.user_completions) AS learners
FROM completions k
JOIN lessons l ON l.id = k.completion_lesson
JOIN courses c ON c.id = l.course_lessons
GROUP BY c.language, c.project, l."order", l.slug
ORDER BY c.language, c.project, l."order";
