-- 155_index_accuracy.sql
-- 20261221120000_index_accuracy: last RG index kept after RG's reset, "beginner" start level, RG's Elo
-- scale, K 20 from the first match for players with an RG index, sliding women gap.
-- Expected values are worked examples: by hand from RG's formula and from the measured women gap.
BEGIN;
SELECT plan(34);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
INSERT INTO games.elo_config(id) VALUES (1) ON CONFLICT DO NOTHING;
UPDATE games.elo_config SET k_new = 40, k_established = 20, new_player_matches = 10, women_gap = 250 WHERE id = 1;

-- No HTTP requests from the rg_id trigger (rolled back at the end).
CREATE OR REPLACE FUNCTION public.invoke_edge_function(p_function_name text, p_body jsonb DEFAULT '{}'::jsonb, p_timeout_ms integer DEFAULT 5000)
RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;

CREATE TEMP TABLE _p (k text PRIMARY KEY, id uuid DEFAULT gen_random_uuid()) ON COMMIT DROP;
CREATE FUNCTION pg_temp.p(text) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO _p (k) VALUES ($1) ON CONFLICT DO NOTHING; SELECT id FROM _p WHERE k = $1 $$;
CREATE FUNCTION pg_temp.hub(text) RETURNS numeric LANGUAGE sql AS $$
  SELECT round(hub_index, 2) FROM games.hub_index WHERE player = (SELECT id FROM _p WHERE k = $1) $$;
CREATE FUNCTION pg_temp.delta(uuid, text) RETURNS numeric LANGUAGE sql AS $$
  SELECT round(delta, 2) FROM games.elo_history WHERE match = $1 AND "user" = (SELECT id FROM _p WHERE k = $2) $$;
-- One rated match over a single set that team A wins; returns the match id.
CREATE FUNCTION pg_temp.win(a1 text, a2 text, b1 text, b2 text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE m uuid;
BEGIN
  INSERT INTO games.match (a_player_1, a_player_2, b_player_1, b_player_2, created_at)
  VALUES (pg_temp.p(a1), pg_temp.p(a2), pg_temp.p(b1), pg_temp.p(b2), clock_timestamp()) RETURNING id INTO m;
  INSERT INTO games.sets (match, set_number, team_a_score, team_b_score) VALUES (m, 1, 21, 15);
  RETURN m;
END $$;

-- Parallel refreshes deadlocked: a replay waited for a row whose update waited for the replay. An update
-- without any row shows that the rating lock is taken before the first row lock.
UPDATE games.players SET rg_index = 1 WHERE false;
SELECT ok(EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid() AND granted),
  'an RG update takes the rating lock before any player row');

-------------------------------------------------------------------------------
-- Start levels and the sliding women gap
-------------------------------------------------------------------------------
INSERT INTO games.players (player, gender, rg_index, start_level) VALUES
  (pg_temp.p('m_beginner'), 'm', NULL, 'beginner'),
  (pg_temp.p('w_beginner'), 'w', NULL, 'beginner'),
  (pg_temp.p('w_none'), 'w', NULL, NULL),
  (pg_temp.p('w700'), 'w', 700, NULL),
  (pg_temp.p('w1050'), 'w', 1050, NULL),
  (pg_temp.p('w1350'), 'w', 1350, NULL),
  (pg_temp.p('w1650'), 'w', 1650, NULL);

SELECT is(pg_temp.hub('m_beginner'), 800.00, 'a beginner without a tournament starts at 800');
SELECT is(pg_temp.hub('w_beginner'), 770.00, 'a woman beginner starts 30 lower (gap at 800)');
SELECT is(pg_temp.hub('w_none'), 1010.00, 'a woman without RG index and level starts at 1200 - 190');
SELECT is(pg_temp.hub('w1350'), 1100.00, 'women gap: the configured 250 at a women index of 1350');
SELECT is(pg_temp.hub('w1650'), 1280.00, 'women gap: 370 at 1650, 40 more per 100 points');
SELECT is(pg_temp.hub('w1050'), 920.00, 'women gap: 130 at 1050, 40 less per 100 points');
SELECT is(pg_temp.hub('w700'), 700.00, 'women gap: never below 0');
UPDATE games.elo_config SET women_gap = 300 WHERE id = 1;
SELECT is(pg_temp.hub('w1650'), 1230.00, 'an admin still moves the gap for every woman');
UPDATE games.elo_config SET women_gap = 250 WHERE id = 1;

-- A guest created with a match can be a beginner too (sign-up: 143_signup_rg_id).
SELECT tests.create_supabase_user('ia_player', 'ia_player@hub.local');
SELECT tests.authenticate_as('ia_player');
SELECT games.add_match_with_sets(
  (SELECT player FROM games.players WHERE linked_user_id = tests.get_supabase_uid('ia_player')), NULL,
  'c1500000-0000-4000-8000-000000000001', 'beginner', 'c1500000-0000-4000-8000-000000000002', NULL,
  'c1500000-0000-4000-8000-000000000003', NULL, '[]'::json);
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT is((SELECT start_level FROM games.players WHERE player = 'c1500000-0000-4000-8000-000000000001'), 'beginner',
  'a new guest keeps the beginner level');

-------------------------------------------------------------------------------
-- RG's Elo scale and the K factor
-------------------------------------------------------------------------------
INSERT INTO games.players (player, gender, rg_index) VALUES
  (pg_temp.p('fav1'), 'm', 1475), (pg_temp.p('fav2'), 'm', 1475),
  (pg_temp.p('rg1'), 'm', 1200), (pg_temp.p('rg2'), 'm', 1200);
INSERT INTO games.players (player, gender) VALUES
  (pg_temp.p('dog1'), 'm'), (pg_temp.p('dog2'), 'm'), (pg_temp.p('new1'), 'm'), (pg_temp.p('new2'), 'm');

-- 275 ahead on the team average (550 on RG's team sum) means 10:1 odds, an expected share of 10/11.
CREATE TEMP TABLE _m (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
INSERT INTO _m VALUES ('fav', pg_temp.win('fav1', 'fav2', 'dog1', 'dog2'));
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'fav'), 'fav1'), 1.82,
  'RG scale: a favourite 275 ahead gains only 20 * 1/11');
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'fav'), 'dog1'), -3.64,
  'RG scale: the underdog loses only 40 * 1/11');

INSERT INTO _m VALUES ('k', pg_temp.win('rg1', 'new1', 'rg2', 'new2'));
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'k'), 'rg1'), 10.00,
  'K 20 from the first match for a player with an RG index');
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'k'), 'new1'), 20.00,
  'K 40 stays for a newcomer without an RG index');

-------------------------------------------------------------------------------
-- RG resets the index after 18 months without a tournament
-------------------------------------------------------------------------------
INSERT INTO games.players (player, gender, rg_id, rg_index) VALUES
  (pg_temp.p('reset'), 'm', 'RES1', 1449), (pg_temp.p('reset_w'), 'w', 'RES2', 1350);
INSERT INTO _m VALUES ('before', pg_temp.win('reset', 'new1', 'rg2', 'new2'));
SELECT pg_temp.hub('reset') AS before_reset \gset

UPDATE games.players SET rg_index = NULL WHERE player IN (pg_temp.p('reset'), pg_temp.p('reset_w'));
SELECT is(pg_temp.hub('reset'), :'before_reset'::numeric, 'reset: the Hub index stays where it was');
SELECT is(pg_temp.hub('reset_w'), 1100.00, 'reset: a woman without matches keeps her start too');
SELECT is((SELECT last_rg_index FROM games.players WHERE player = pg_temp.p('reset')), 1449::numeric,
  'reset: the last RG index is kept');
SELECT is((SELECT rg_index FROM games.players WHERE player = pg_temp.p('reset')), NULL,
  'reset: the profile still shows no current RG index');

INSERT INTO _m VALUES ('after', pg_temp.win('rg1', 'new1', 'reset', 'new2'));
SELECT ok((SELECT abs(l.delta * 2 - n.delta) < 0.001 FROM games.elo_history l, games.elo_history n
            WHERE l.match = n.match AND l.match = (SELECT id FROM _m WHERE k = 'after')
              AND l."user" = pg_temp.p('reset') AND n."user" = pg_temp.p('new2')),
  'reset: the player still counts as an RG player (K 20, half of a newcomer)');

UPDATE games.players SET start_level = 'basic' WHERE player = pg_temp.p('reset_w');
SELECT is(pg_temp.hub('reset_w'), 1100.00, 'reset: the last RG index wins over a start level');

SELECT array_agg(pg_temp.hub(k) ORDER BY k)::text AS before_replay FROM _p \gset
SELECT games.recompute_all_elo_from_scratch();
SELECT is((SELECT array_agg(pg_temp.hub(k) ORDER BY k)::text FROM _p), :'before_replay',
  'reset: a full replay gives the same Hub indexes');

-- Back in a tournament: RG shows an index again, only the difference to the last one counts.
SELECT pg_temp.hub('reset') AS before_return \gset
UPDATE games.players SET rg_index = 1429 WHERE player = pg_temp.p('reset');
SELECT is(pg_temp.hub('reset'), :'before_return'::numeric - 20, 'return: the Hub index moves by new minus last RG index');
SELECT is((SELECT last_rg_index FROM games.players WHERE player = pg_temp.p('reset')), NULL,
  'return: the current RG index replaces the last one');

-- RG reset before the player joined: the edge function finds the last value in Playerzone's history.
INSERT INTO games.players (player, gender, rg_id) VALUES (pg_temp.p('late'), 'm', 'LAT1');
SELECT is(pg_temp.hub('late'), 1200.00, 'before the lookup the player starts at the default');
UPDATE games.players SET rg_index = NULL, last_rg_index = 860 WHERE player = pg_temp.p('late');
SELECT is(pg_temp.hub('late'), 860.00, 'a last RG index from Playerzone''s history becomes the start');
UPDATE games.players SET rg_index = NULL WHERE player = pg_temp.p('late');
SELECT is(pg_temp.hub('late'), 860.00, 'the next daily refresh without an index keeps it');
INSERT INTO _m VALUES ('late', pg_temp.win('late', 'new1', 'rg2', 'new2'));
UPDATE games.players SET last_rg_index = 960 WHERE player = pg_temp.p('late');
SELECT is(pg_temp.hub('late') - pg_temp.delta((SELECT id FROM _m WHERE k = 'late'), 'late'), 960.00,
  'a corrected last RG index moves a player who already played');

-- Another RG ID is another person, another gender another RG ranking: the old value no longer fits.
UPDATE games.players SET gender = 'w' WHERE player = pg_temp.p('late');
SELECT is((SELECT last_rg_index FROM games.players WHERE player = pg_temp.p('late')), NULL, 'a new gender drops the last RG index');
UPDATE games.players SET rg_index = NULL WHERE player = pg_temp.p('reset');
SELECT is((SELECT last_rg_index FROM games.players WHERE player = pg_temp.p('reset')), 1429::numeric, 'a second reset keeps the newer value');
UPDATE games.players SET rg_id = 'RES9' WHERE player = pg_temp.p('reset');
SELECT is((SELECT last_rg_index FROM games.players WHERE player = pg_temp.p('reset')), NULL, 'a new RG ID drops the last RG index');

-------------------------------------------------------------------------------
-- What users may see and change
-------------------------------------------------------------------------------
INSERT INTO games.players (player, gender, last_rg_index, hide_rating) VALUES
  (pg_temp.p('open_last'), 'm', 1300, false), (pg_temp.p('hidden_last'), 'm', 1300, true);
SELECT pg_temp.p('open_last') AS open_last, pg_temp.p('hidden_last') AS hidden_last \gset
SELECT tests.authenticate_as('ia_player');
SELECT is((SELECT last_rg_index FROM games.players_public WHERE player = :'open_last'), 1300::numeric,
  'the last RG index is readable like the RG index');
SELECT is((SELECT last_rg_index FROM games.players_public WHERE player = :'hidden_last'), NULL,
  'and hidden together with it');
SELECT throws_ok($$ UPDATE games.players SET last_rg_index = 3000 WHERE linked_user_id = auth.uid() $$, '42501', NULL,
  'users cannot set their own last RG index');
UPDATE games.players SET start_level = 'beginner' WHERE linked_user_id = auth.uid();
SELECT is((SELECT start_level FROM games.players_public WHERE linked_user_id = auth.uid()), 'beginner',
  'users pick the beginner level in their profile');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
