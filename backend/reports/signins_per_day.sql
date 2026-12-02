-- Sign-ins (refresh-token sessions created) per UTC day and the number of distinct learners.
SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
       count(*) AS sign_ins,
       count(DISTINCT user_sessions) AS learners
FROM sessions
GROUP BY day
ORDER BY day;
