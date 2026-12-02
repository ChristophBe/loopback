-- Sign-ins per UTC day: the learners who signed in or refreshed their token.
-- Every refresh rotates the refresh token into a new session row, so
-- `sessions` counts rotations too; `learners` is the number of returning learners.
SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
       count(DISTINCT user_sessions) AS learners,
       count(*) AS sessions
FROM sessions
GROUP BY day
ORDER BY day;
