-- Regression tests for 20261217140000_constellation_guest_queries.sql:
-- guest_players lists named guests with a match, start_level_indexes gives the RG percentiles.
BEGIN;
SELECT plan(3);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user('cgq_organizer', 'cgq_organizer@guest-queries.local');
INSERT INTO public.user_direct_grants("user", kind, key)
VALUES (tests.get_supabase_uid('cgq_organizer'), 'perm', 'constellations.use');

-- Only the RG indexes of this test count for the percentiles (rolled back at the end).
UPDATE games.players SET rg_index = 0;

-- A guest without a match and a guest with a blank name are left out.
INSERT INTO games.players (player, display_name, gender) VALUES
  ('b0000000-0000-4000-8000-000000000005', 'Erik ohne Spiel', 'm'),
  ('b0000000-0000-4000-8000-000000000006', '  ', 'm');

SELECT tests.authenticate_as('cgq_organizer');
SELECT games.add_match_with_sets(
  'b0000000-0000-4000-8000-000000000001', 1400, 'b0000000-0000-4000-8000-000000000002', 1000,
  'b0000000-0000-4000-8000-000000000003', 1200, 'b0000000-0000-4000-8000-000000000006', 1100,
  '[]'::json,
  player_names => '{"b0000000-0000-4000-8000-000000000001":"Anna","b0000000-0000-4000-8000-000000000002":"Bert","b0000000-0000-4000-8000-000000000003":"Carla"}'::json
);

SELECT is(
  (SELECT count(*)::int FROM games.start_level_indexes() WHERE beginner = 1000 AND intermediate = 1000 AND advanced = 1000),
  1,
  'without any RG index every level starts at 1000'
);

SELECT results_eq(
  $$ SELECT display_name FROM games.guest_players() WHERE player::text LIKE 'b0000000-%' $$,
  $$ VALUES ('Anna'), ('Bert'), ('Carla') $$,
  'only named guests with at least one match are listed'
);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
UPDATE games.players SET rg_index = 1000 + 100 * right(player::text, 1)::int
WHERE player::text LIKE 'b0000000-%';
-- RG indexes 1100, 1200, 1300, 1500, 1600 (player 4 does not exist)

SELECT tests.authenticate_as('cgq_organizer');
SELECT results_eq(
  $$ SELECT beginner, intermediate, advanced FROM games.start_level_indexes() $$,
  $$ VALUES (1200, 1300, 1500) $$,
  'levels are the 25th / 50th / 75th percentile of the RG indexes'
);

SELECT * FROM finish();
ROLLBACK;
