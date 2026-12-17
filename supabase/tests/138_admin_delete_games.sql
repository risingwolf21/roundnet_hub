-- Regression tests for 20261203190000_admin_delete_games.sql:
-- holders of games.admin enter scores in and delete any game, and deleting a played game takes back its rating changes.
BEGIN;
SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
INSERT INTO games.elo_config(id) VALUES (1) ON CONFLICT DO NOTHING;

SELECT tests.create_supabase_user(n, n || '@admin-delete-games.local')
FROM unnest(ARRAY['adg_admin', 'adg_player']) n;

INSERT INTO public.user_direct_grants("user", kind, key)
VALUES (tests.get_supabase_uid('adg_admin'), 'perm', 'games.admin');

CREATE TEMP TABLE _p (k text, id uuid) ON COMMIT DROP;
INSERT INTO _p SELECT k, gen_random_uuid() FROM unnest(ARRAY['a1', 'a2', 'b1', 'b2']) k;
CREATE TEMP TABLE _m ON COMMIT DROP AS
SELECT games.add_match_with_sets(
  (SELECT id FROM _p WHERE k = 'a1'), NULL, (SELECT id FROM _p WHERE k = 'a2'), NULL,
  (SELECT id FROM _p WHERE k = 'b1'), NULL, (SELECT id FROM _p WHERE k = 'b2'), NULL,
  '[{"team_a_score": 21, "team_b_score": 15}]'::json, is_public => false) AS id;
GRANT SELECT ON _p, _m TO PUBLIC;

SELECT ok((SELECT hub_index FROM games.player_strength WHERE player = (SELECT id FROM _p WHERE k = 'a1')) > 1200,
  'the played game raised the winner''s index');

-- Someone who did not play in it cannot delete it.
SELECT tests.authenticate_as('adg_player');
DELETE FROM games.match WHERE id = (SELECT id FROM _m);
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM games.match WHERE id = (SELECT id FROM _m)),
  'a player without games.admin cannot delete a foreign game');

SELECT tests.authenticate_as('adg_admin');
SELECT is((SELECT count(*) FROM games.match WHERE id = (SELECT id FROM _m)), 1::bigint,
  'games.admin sees a private game they did not play in');
-- Enters a score in a private game they did not play in (as the app does: upsert, then read back).
INSERT INTO games.sets(match, set_number, team_a_score, team_b_score)
VALUES ((SELECT id FROM _m), 2, 21, 19);
SELECT is((SELECT count(*) FROM games.sets WHERE match = (SELECT id FROM _m)), 2::bigint,
  'games.admin enters and sees the sets of a private game they did not play in');
UPDATE games.sets SET team_b_score = 17 WHERE match = (SELECT id FROM _m) AND set_number = 2;
SELECT is((SELECT team_b_score FROM games.sets WHERE match = (SELECT id FROM _m) AND set_number = 2), 17::bigint,
  'games.admin corrects a set of a game they did not play in');
DELETE FROM games.match WHERE id = (SELECT id FROM _m);
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT ok(NOT EXISTS (SELECT 1 FROM games.match WHERE id = (SELECT id FROM _m)),
  'games.admin deletes a game they did not play in');
SELECT is((SELECT array_agg(DISTINCT hub_index) FROM games.player_strength WHERE player IN (SELECT id FROM _p)),
  ARRAY[1200]::numeric[], 'deleting the game takes back the index changes');
SELECT is((SELECT sum(matches_played) FROM games.players WHERE player IN (SELECT id FROM _p)),
  0::bigint, 'deleting the game takes back the match counts');

SELECT * FROM finish();
ROLLBACK;
