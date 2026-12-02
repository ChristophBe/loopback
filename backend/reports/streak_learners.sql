-- Learners with at least one run of 2 or more consecutive days in streak_days (the learner's local calendar days with a completion).
WITH runs AS (
  SELECT user_streak_days AS learner,
         date - (row_number() OVER (PARTITION BY user_streak_days ORDER BY date))::int AS run
  FROM streak_days
), run_lengths AS (
  SELECT learner, count(*) AS days
  FROM runs
  GROUP BY learner, run
)
SELECT count(DISTINCT learner) AS learners_with_streak_of_2_or_more
FROM run_lengths
WHERE days >= 2;
