-- 20261224200000_my_stats: own visits and matches per calendar year.
-- All data lies in 2001 to 2003, and the tests create their own users, so seed data never counts.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(13);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@my-stats.test')
FROM unnest(ARRAY['ms_me','ms_partner','ms_rival','ms_other']) n;
UPDATE public."user" SET name = 'MS Partner' WHERE id = tests.get_supabase_uid('ms_partner');
UPDATE public."user" SET name = 'MS Rival' WHERE id = tests.get_supabase_uid('ms_rival');

-- ---------------------------------------------------------------------------------------------
-- Trainings. Nobody is a member of the group: visits stay after leaving it.
-- ---------------------------------------------------------------------------------------------
\set grp '00000000-0000-0000-0000-0000000158a1'
INSERT INTO public.event_group(id, name, access) VALUES (:'grp', 'MS Group', 'hidden');

SELECT tests.authenticate_as_service_role();
INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group","isCancelled",needs_trainer) VALUES
  ('ms-a1', 'Vereinstraining', '', '2002-01-07 18:00', '2002-01-07 20:00', :'grp', false, true),
  ('ms-a2', 'Vereinstraining', '', '2002-01-14 18:00', '2002-01-14 20:00', :'grp', false, true),
  ('ms-b1', 'Techniktraining', '', '2002-01-23 18:00', '2002-01-23 20:00', :'grp', false, true),
  -- Same week as the one before: one more visit, not one more week.
  ('ms-b2', 'Vereinstraining', '', '2002-01-24 18:00', '2002-01-24 20:00', :'grp', false, true),
  ('ms-c1', 'Techniktraining', '', '2002-03-04 18:00', '2002-03-04 20:00', :'grp', false, true),
  -- An event without a trainer counts too.
  ('ms-p',  'Weihnachtsfeier', '', '2002-02-18 18:00', '2002-02-18 20:00', :'grp', false, false),
  -- Not visits: cancelled, declined, someone else's, not over yet.
  ('ms-x1', 'Vereinstraining', '', '2002-02-04 18:00', '2002-02-04 20:00', :'grp', true,  true),
  ('ms-x2', 'Vereinstraining', '', '2002-02-11 18:00', '2002-02-11 20:00', :'grp', false, true),
  ('ms-x4', 'Vereinstraining', '', '2002-02-25 18:00', '2002-02-25 20:00', :'grp', false, true),
  ('ms-x5', 'Vereinstraining', '', now() + interval '1 day', now() + interval '2 days', :'grp', false, true),
  -- 23:30 in UTC on New Year's Eve is already 2002 in Germany.
  ('ms-ny', 'Neujahrstraining', '', '2001-12-31 23:30', '2002-01-01 01:00', :'grp', false, true),
  ('ms-old', 'Vereinstraining', '', '2001-06-05 18:00', '2001-06-05 20:00', :'grp', false, true);

INSERT INTO public.event_attendance_user_mapping("user", event, state)
SELECT tests.get_supabase_uid(s.u), e.id, s.state::public."EventAttendance"
FROM (VALUES ('ms_me','ms-a1','Attending'), ('ms_me','ms-a2','AttendingAsTrainer'), ('ms_me','ms-b1','Attending'),
             ('ms_me','ms-b2','AttendingAsTrial'), ('ms_me','ms-c1','Attending'),
             ('ms_me','ms-x1','Attending'), ('ms_me','ms-x2','Declined'), ('ms_me','ms-p','Attending'),
             ('ms_other','ms-x4','Attending'), ('ms_me','ms-x5','Attending'),
             ('ms_me','ms-ny','Attending'), ('ms_me','ms-old','Attending')) AS s(u, "key", state)
JOIN public.events e ON e."key" = s."key";
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.authenticate_as('ms_me');
SELECT results_eq(
  $$ SELECT year, attended FROM public.my_training_stats() $$,
  $$ VALUES (2002, 7), (2001, 1), (NULL, 8) $$,
  'counts past, not cancelled events the user attended as player, trainer or trial, per year and in total');
SELECT is((SELECT month_counts FROM public.my_training_stats() WHERE year = 2002), ARRAY[5,1,1,0,0,0,0,0,0,0,0,0],
  'visits per month in German time');
SELECT is((SELECT month_counts FROM public.my_training_stats() WHERE year IS NULL), ARRAY[5,1,1,0,0,1,0,0,0,0,0,0],
  'visits per month over all years');
SELECT results_eq(
  $$ SELECT year, attended_year_before FROM public.my_training_stats() $$,
  $$ VALUES (2002, 1), (2001, 0), (NULL, 0) $$, 'visits in the year before');
SELECT results_eq(
  $$ SELECT year, longest_streak_weeks FROM public.my_training_stats() $$,
  $$ VALUES (2002, 4), (2001, 1), (NULL, 4) $$, 'four weeks in a row in January, two visits in one week count once');
SELECT results_eq(
  $$ SELECT year, top_title, top_count FROM public.my_training_stats() $$,
  $$ VALUES (2002, 'Vereinstraining'::text, 3), (2001, 'Vereinstraining', 1), (NULL, 'Vereinstraining', 4) $$,
  'the most visited training');
SELECT tests.authenticate_as('ms_partner');
SELECT is_empty($$ SELECT * FROM public.my_training_stats() $$, 'nothing for someone without visits');

-- ---------------------------------------------------------------------------------------------
-- Matches
-- ---------------------------------------------------------------------------------------------
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- Only members of some group may read the names of other users.
\set own_grp '00000000-0000-0000-0000-0000000158a2'
INSERT INTO public.event_group(id, name, access) VALUES (:'own_grp', 'MS Own Group', 'open');
INSERT INTO public.group_user_mapping("user", "group", role) VALUES (tests.get_supabase_uid('ms_me'), :'own_grp', 'user');

CREATE FUNCTION pg_temp.player_of(p_user text) RETURNS uuid LANGUAGE sql AS
  $$ SELECT player FROM games.players WHERE linked_user_id = tests.get_supabase_uid(p_user) $$;
-- ms_me is always in team A with ms_partner, unless p_swapped puts them into team B.
CREATE FUNCTION pg_temp.add_match(p_at timestamptz, p_score_me int, p_score_them int, p_rated boolean DEFAULT true, p_swapped boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_match uuid;
  v_us uuid[] := ARRAY[pg_temp.player_of('ms_me'), pg_temp.player_of('ms_partner')];
  v_them uuid[] := ARRAY[pg_temp.player_of('ms_rival'), pg_temp.player_of('ms_other')];
  v_a uuid[] := CASE WHEN p_swapped THEN v_them ELSE v_us END;
  v_b uuid[] := CASE WHEN p_swapped THEN v_us ELSE v_them END;
BEGIN
  INSERT INTO games.match (a_player_1, a_player_2, b_player_1, b_player_2, rated, is_public, created_at)
  VALUES (v_a[1], v_a[2], v_b[1], v_b[2], p_rated, false, p_at) RETURNING id INTO v_match;
  IF p_score_me IS NULL THEN RETURN; END IF;
  INSERT INTO games.sets (match, set_number, team_a_score, team_b_score)
  VALUES (v_match, 1, CASE WHEN p_swapped THEN p_score_them ELSE p_score_me END,
                      CASE WHEN p_swapped THEN p_score_me ELSE p_score_them END);
END $$;
SELECT pg_temp.add_match('2002-05-01', 21, 10);
SELECT pg_temp.add_match('2002-05-02', 21, 10, true, true);
SELECT pg_temp.add_match('2002-05-03', 10, 21);
SELECT pg_temp.add_match('2002-05-04', 21, 10, false);  -- not rated
SELECT pg_temp.add_match('2002-05-05', NULL, NULL);     -- no score yet
SELECT pg_temp.add_match('2003-05-01', 10, 21);
SELECT pg_temp.add_match('2003-05-02', 10, 21, true, true);

SELECT tests.authenticate_as('ms_me');
SELECT results_eq(
  $$ SELECT year, played, wins FROM games.my_match_stats() $$,
  $$ VALUES (2003, 2, 0), (2002, 3, 2), (NULL, 5, 2) $$, 'only rated matches with a result count, on either side');
SELECT results_eq(
  $$ SELECT best_partner->>'name', (best_partner->>'wins')::int, (best_partner->>'played')::int
       FROM games.my_match_stats() WHERE year = 2002 $$,
  $$ VALUES ('MS Partner'::text, 2, 3) $$, 'the best partner');
SELECT results_eq(
  $$ SELECT year, (frequent_opponent->>'played')::int FROM games.my_match_stats() $$,
  $$ VALUES (2003, NULL::int), (2002, 3), (NULL, 5) $$,
  'the most frequent opponent, but nobody after only two matches');
SELECT results_eq(
  $$ SELECT year, (toughest_opponent->>'wins')::int FROM games.my_match_stats() $$,
  $$ VALUES (2003, NULL::int), (2002, NULL), (NULL, 2) $$,
  'a toughest opponent only when the user lost more than they won');

SELECT tests.clear_authentication();
SELECT throws_ok($$ SELECT * FROM public.my_training_stats() $$, '42501', NULL, 'signed-out users have no training stats');
SELECT throws_ok($$ SELECT * FROM games.my_match_stats() $$, '42501', NULL, 'signed-out users have no match stats');

SELECT * FROM finish();
ROLLBACK;
