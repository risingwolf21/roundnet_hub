-- Regression tests for 20261202150000_constellations_page_delete_matches.sql:
-- the organiser of /constellations deletes unscored matches they saved, nothing else.
BEGIN;
SELECT plan(4);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@constellations-delete.local')
FROM unnest(ARRAY['cd_organizer', 'cd_other']) n;

INSERT INTO public.user_direct_grants("user", kind, key)
SELECT tests.get_supabase_uid(n), 'perm', 'constellations.use' FROM unnest(ARRAY['cd_organizer', 'cd_other']) n;

CREATE TEMP TABLE _m (k text, id uuid) ON COMMIT DROP;
GRANT SELECT, INSERT ON _m TO PUBLIC;

CREATE FUNCTION pg_temp.add_guest_match(k text, sets json) RETURNS void LANGUAGE sql AS $$
  INSERT INTO _m SELECT k, games.add_match_with_sets(
    gen_random_uuid(), 1000, gen_random_uuid(), 1000, gen_random_uuid(), 1000, gen_random_uuid(), 1000, sets
  )
$$;
GRANT EXECUTE ON FUNCTION pg_temp.add_guest_match(text, json) TO PUBLIC;

SELECT tests.authenticate_as('cd_organizer');
SELECT pg_temp.add_guest_match('unscored', '[]'::json);
SELECT pg_temp.add_guest_match('scored', '[{"team_a_score": 21, "team_b_score": 15}]'::json);
SELECT pg_temp.add_guest_match('foreign', '[]'::json);

-- The third match belongs to someone else.
RESET ROLE;
UPDATE games.match SET created_by = tests.get_supabase_uid('cd_other') WHERE id = (SELECT id FROM _m WHERE k = 'foreign');

SELECT tests.authenticate_as('cd_organizer');
DELETE FROM games.match WHERE id IN (SELECT id FROM _m);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT ok(NOT EXISTS (SELECT 1 FROM games.match WHERE id = (SELECT id FROM _m WHERE k = 'unscored')),
  'the organiser deletes an unscored match they saved');
SELECT ok(EXISTS (SELECT 1 FROM games.match WHERE id = (SELECT id FROM _m WHERE k = 'scored')),
  'a match with scores stays');
SELECT ok(EXISTS (SELECT 1 FROM games.match WHERE id = (SELECT id FROM _m WHERE k = 'foreign')),
  'a match someone else saved stays');

DELETE FROM public.user_direct_grants WHERE "user" = tests.get_supabase_uid('cd_organizer');
INSERT INTO _m SELECT 'again', games.add_match_with_sets(
  gen_random_uuid(), 1000, gen_random_uuid(), 1000, gen_random_uuid(), 1000, gen_random_uuid(), 1000, '[]'::json,
  created_by => tests.get_supabase_uid('cd_organizer'));
SELECT tests.authenticate_as('cd_organizer');
DELETE FROM games.match WHERE id = (SELECT id FROM _m WHERE k = 'again');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM games.match WHERE id = (SELECT id FROM _m WHERE k = 'again')),
  'without constellations.use the organiser cannot delete it');

SELECT * FROM finish();
ROLLBACK;
