-- Regression tests for 20261217140000_constellation_guest_queries.sql:
-- guest_players lists named guests with a match.
BEGIN;
SELECT plan(1);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user('cgq_organizer', 'cgq_organizer@guest-queries.local');
INSERT INTO public.user_direct_grants("user", kind, key)
VALUES (tests.get_supabase_uid('cgq_organizer'), 'perm', 'constellations.use');

-- A guest without a match and a guest with a blank name are left out.
INSERT INTO games.players (player, display_name, gender) VALUES
  ('b0000000-0000-4000-8000-000000000005', 'Erik ohne Spiel', 'm'),
  ('b0000000-0000-4000-8000-000000000006', '  ', 'm');

SELECT tests.authenticate_as('cgq_organizer');
SELECT games.add_match_with_sets(
  'b0000000-0000-4000-8000-000000000001', 'contender', 'b0000000-0000-4000-8000-000000000002', 'basic',
  'b0000000-0000-4000-8000-000000000003', null, 'b0000000-0000-4000-8000-000000000006', 'intermediate',
  '[]'::json,
  player_names => '{"b0000000-0000-4000-8000-000000000001":"Anna","b0000000-0000-4000-8000-000000000002":"Bert","b0000000-0000-4000-8000-000000000003":"Carla"}'::json
);

SELECT results_eq(
  $$ SELECT display_name FROM games.guest_players() WHERE player::text LIKE 'b0000000-%' $$,
  $$ VALUES ('Anna'), ('Bert'), ('Carla') $$,
  'only named guests with at least one match are listed'
);

SELECT * FROM finish();
ROLLBACK;
