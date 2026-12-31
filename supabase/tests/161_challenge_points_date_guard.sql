-- Points can only be logged for a day that is not in the future and inside the challenge window.
-- Guards increase_challenge_stats_count (migration 20261231090000) against leaderboard manipulation
-- by back-/future-dating entries. Back-dating to an earlier day inside the window stays allowed.
BEGIN;
SET LOCAL TIME ZONE 'UTC';

SELECT plan(4);

-- A group the test user is a full member of.
WITH g AS (
  SELECT public.create_group_with_user(
    'Point Date Guard Group', 'pdg', '#123456', 'open',
    tests.get_supabase_uid('user_1a'), 'admin', NULL
  ) AS grp
)
SELECT (g.grp).id AS grp_id FROM g \gset

-- A challenge whose whole window is in the past, so an "after end" day can still be before now().
SELECT gen_random_uuid() AS ch_id \gset
INSERT INTO public.challenge (id, name, max_points_per_week, max_points_per_day, start_date, end_date, "group", automated)
VALUES (:'ch_id'::uuid, 'Guard Challenge', 100, 100,
        now() - interval '20 days', now() - interval '5 days', :'grp_id'::uuid, FALSE);

SELECT tests.authenticate_as('user_1a');

-- Inside the window and in the past: allowed.
SELECT lives_ok(
  format('SELECT public.increase_challenge_stats_count(%L::uuid, 1, (%L)::timestamptz, NULL)',
         :'ch_id', (now() - interval '10 days')::text),
  'A day inside the challenge window is accepted'
);

-- Future day: rejected.
SELECT throws_like(
  format('SELECT public.increase_challenge_stats_count(%L::uuid, 1, (%L)::timestamptz, NULL)',
         :'ch_id', (now() + interval '1 day')::text),
  '%future%',
  'A day in the future is rejected'
);

-- Before the challenge started: rejected.
SELECT throws_like(
  format('SELECT public.increase_challenge_stats_count(%L::uuid, 1, (%L)::timestamptz, NULL)',
         :'ch_id', (now() - interval '30 days')::text),
  '%before the challenge started%',
  'A day before the challenge start is rejected'
);

-- After the challenge ended (but not in the future): rejected.
SELECT throws_like(
  format('SELECT public.increase_challenge_stats_count(%L::uuid, 1, (%L)::timestamptz, NULL)',
         :'ch_id', (now() - interval '2 days')::text),
  '%after the challenge ended%',
  'A day after the challenge end is rejected'
);

SELECT * FROM finish();
ROLLBACK;
