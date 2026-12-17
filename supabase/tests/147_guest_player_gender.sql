-- Regression tests for 20261217120000_guest_player_gender.sql:
-- add_match_with_sets creates new guest players with the gender picked in constellations.
BEGIN;
SELECT plan(3);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user('gpg_organizer', 'gpg_organizer@guest-gender.local');
INSERT INTO public.user_direct_grants("user", kind, key)
VALUES (tests.get_supabase_uid('gpg_organizer'), 'perm', 'constellations.use');

SELECT tests.authenticate_as('gpg_organizer');
SELECT lives_ok($$
  SELECT games.add_match_with_sets(
    'a0000000-0000-4000-8000-000000000001', 'advanced', 'a0000000-0000-4000-8000-000000000002', 'intermediate',
    'a0000000-0000-4000-8000-000000000003', 'intermediate', 'a0000000-0000-4000-8000-000000000004', 'basic',
    '[]'::json,
    player_names => '{"a0000000-0000-4000-8000-000000000001":"Lena","a0000000-0000-4000-8000-000000000002":"Ben","a0000000-0000-4000-8000-000000000003":"Cleo","a0000000-0000-4000-8000-000000000004":"Dave"}'::json,
    player_genders => '{"a0000000-0000-4000-8000-000000000001":"w","a0000000-0000-4000-8000-000000000003":"w"}'::json
  )
$$, 'a holder of constellations.use creates a match of new guests with their genders');

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT results_eq(
  $$ SELECT p.display_name, p.gender, round(s.hub_index)::int FROM games.players p
     JOIN games.player_strength s ON s.player = p.player
     WHERE p.player::text LIKE 'a0000000-0000-4000-8000-00000000000%' ORDER BY p.display_name $$,
  $$ VALUES ('Ben', 'm', 1100), ('Cleo', 'w', 850), ('Dave', 'm', 1000), ('Lena', 'w', 1000) $$,
  'new guests get the picked gender (default m) and the start index of their level (minus the women gap)'
);

SELECT is(
  (SELECT gender FROM games.players WHERE player = 'a0000000-0000-4000-8000-000000000001'),
  'w',
  'the gender is stored on the guest player for the next time'
);

SELECT * FROM finish();
ROLLBACK;
