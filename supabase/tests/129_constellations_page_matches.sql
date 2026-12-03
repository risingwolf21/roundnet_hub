-- Regression tests for 20261202140000_constellations_page_matches.sql:
-- holders of constellations.use may create matches they do not play in (rounds of the /constellations page).
BEGIN;
SELECT plan(3);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@constellations-page.local')
FROM unnest(ARRAY['cp_organizer', 'cp_plain']) n;

INSERT INTO public.user_direct_grants("user", kind, key)
VALUES (tests.get_supabase_uid('cp_organizer'), 'perm', 'constellations.use');

CREATE FUNCTION pg_temp.add_guest_match() RETURNS uuid LANGUAGE sql AS $$
  SELECT games.add_match_with_sets(
    gen_random_uuid(), 1000, gen_random_uuid(), 1000, gen_random_uuid(), 1000, gen_random_uuid(), 1000,
    '[]'::json, player_names => '{}'::json
  )
$$;
GRANT EXECUTE ON FUNCTION pg_temp.add_guest_match() TO PUBLIC;

SELECT tests.authenticate_as('cp_organizer');
SELECT lives_ok($$ SELECT pg_temp.add_guest_match() $$,
  'a holder of constellations.use creates a match of four guests without playing in it');

SELECT tests.authenticate_as('cp_plain');
SELECT throws_ok($$ SELECT pg_temp.add_guest_match() $$,
  'P0001', 'Benutzer muss selbst im Match vorkommen oder autorisiert sein',
  'without the right a user cannot create a match they do not play in');

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT is((SELECT count(*)::int FROM games.match WHERE created_by::text = tests.get_supabase_uid('cp_organizer')::text), 1,
  'the match is stored, without sets, for the players to fill in');

SELECT * FROM finish();
ROLLBACK;
