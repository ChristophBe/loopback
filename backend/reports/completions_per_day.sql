-- Lesson completions per UTC day and the number of distinct learners.
SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
       count(*) AS completions,
       count(DISTINCT user_completions) AS learners
FROM completions
GROUP BY day
ORDER BY day;
