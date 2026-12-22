-- 20261217150000_hidden_hub_index: one hidden Hub index per player (docs/plans/index-rework).
-- Driven only through the games API: players, matches and sets in, Hub index / history / ranking out.
BEGIN;
SELECT plan(61);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
INSERT INTO games.elo_config(id) VALUES (1) ON CONFLICT DO NOTHING;
UPDATE games.elo_config SET k_new = 40, k_established = 20, new_player_matches = 10, ranked_matches = 5, women_gap = 250 WHERE id = 1;

CREATE TEMP TABLE _p (k text PRIMARY KEY, id uuid DEFAULT gen_random_uuid()) ON COMMIT DROP;
GRANT SELECT ON _p TO PUBLIC;
INSERT INTO _p (k) SELECT unnest(ARRAY[
  'man_rg', 'woman_rg', 'woman_both', 'man_level', 'woman_level', 'nobody',
  'a1', 'a2', 'b1', 'b2', 'vet', 'strong1', 'strong2', 'weak1', 'weak2', 'old1', 'old2', 'rg_only', 'flip'
]);
CREATE FUNCTION pg_temp.p(text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM _p WHERE k = $1 $$;
CREATE FUNCTION pg_temp.hub(text) RETURNS numeric LANGUAGE sql AS $$
  SELECT round(hub_index, 2) FROM games.hub_index WHERE player = (SELECT id FROM _p WHERE k = $1) $$;
CREATE FUNCTION pg_temp.delta(uuid, text) RETURNS numeric LANGUAGE sql AS $$
  SELECT round(delta, 2) FROM games.elo_history WHERE match = $1 AND "user" = (SELECT id FROM _p WHERE k = $2) $$;
-- A match with its sets; returns the match id.
CREATE FUNCTION pg_temp.play(a1 text, a2 text, b1 text, b2 text, sets int[], rated boolean DEFAULT true)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE m uuid; i int;
BEGIN
  -- clock_timestamp: every match is later than the one before (now() is fixed inside the test transaction).
  INSERT INTO games.match (a_player_1, a_player_2, b_player_1, b_player_2, rated, created_at)
  VALUES (pg_temp.p(a1), pg_temp.p(a2), pg_temp.p(b1), pg_temp.p(b2), rated, clock_timestamp()) RETURNING id INTO m;
  FOR i IN 1 .. array_length(sets, 1) LOOP
    INSERT INTO games.sets (match, set_number, team_a_score, team_b_score) VALUES (m, i, sets[i][1], sets[i][2]);
  END LOOP;
  RETURN m;
END $$;

-------------------------------------------------------------------------------
-- Start index
-------------------------------------------------------------------------------
INSERT INTO games.players (player, gender, rg_index, start_level) VALUES
  (pg_temp.p('man_rg'), 'm', 1500, NULL),
  (pg_temp.p('woman_rg'), 'w', 1400, NULL),
  (pg_temp.p('woman_both'), 'w', 1700, NULL),
  (pg_temp.p('man_level'), 'm', NULL, 'advanced'),
  (pg_temp.p('woman_level'), 'w', NULL, 'contender'),
  (pg_temp.p('nobody'), 'm', NULL, NULL);

SELECT is(pg_temp.hub('man_rg'), 1500.00, 'start: a man starts at his RG index');
SELECT is(pg_temp.hub('woman_rg'), 1130.00, 'start: a woman starts at her women RG index - women gap (270 at 1400)');
SELECT is(pg_temp.hub('woman_both'), 1310.00, 'start: a strong woman starts at women index - gap, never lower because she played open');
SELECT is(pg_temp.hub('man_level'), 1250.00, 'start: without RG the start level''s RG division value counts');
SELECT is(pg_temp.hub('woman_level'), 1130.00, 'start: a woman''s start level is lowered by the women gap');
SELECT is(pg_temp.hub('nobody'), 1200.00, 'start: no RG index and no start level = 1200');

-------------------------------------------------------------------------------
-- Match rating
-------------------------------------------------------------------------------
INSERT INTO games.players (player, gender, start_level) VALUES
  (pg_temp.p('a1'), 'm', NULL), (pg_temp.p('a2'), 'w', 'contender'),
  (pg_temp.p('b1'), 'm', NULL), (pg_temp.p('b2'), 'm', NULL),
  (pg_temp.p('vet'), 'm', NULL),
  (pg_temp.p('strong1'), 'm', NULL), (pg_temp.p('strong2'), 'm', NULL),
  (pg_temp.p('weak1'), 'm', NULL), (pg_temp.p('weak2'), 'm', NULL);
-- a2 is a woman at 1400 - 270 = 1130; make everybody in the first match 1200 except her partner to even it out.
UPDATE games.hub_index SET hub_index = 1270 WHERE player = pg_temp.p('a1');

-- Team A (1270 + 1130) / 2 = 1200 vs team B 1200: even; 2:1 is a set share of 2/3.
CREATE TEMP TABLE _m (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
INSERT INTO _m VALUES ('even21', pg_temp.play('a1', 'a2', 'b1', 'b2', ARRAY[[21,10],[15,21],[21,19]]));
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'even21'), 'a1'), 6.67,
  'set share: an even 2:1 gives the winners K * (2/3 - 1/2), no gender handicap for the mixed team');
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'even21'), 'b2'), -6.67, 'set share: the losers lose the same');
SELECT is((SELECT count(*)::int FROM games.elo_history WHERE match = (SELECT id FROM _m WHERE k = 'even21')), 4,
  'every player of the match gets a history row');
SELECT is((SELECT matches_played FROM games.players WHERE player = pg_temp.p('a1')), 1, 'the match is counted');

-- 1:1 between even teams is a draw, however the points went.
UPDATE games.hub_index SET hub_index = 1200 WHERE player IN (pg_temp.p('a1'), pg_temp.p('a2'), pg_temp.p('b1'), pg_temp.p('b2'));
INSERT INTO _m VALUES ('draw', pg_temp.play('a1', 'a2', 'b1', 'b2', ARRAY[[21,19],[2,21]]));
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'draw'), 'a1'), 0.00, 'a 1:1 is a draw; points inside sets are ignored');

-- An established player (10+ rated matches) moves with K 20, the newcomer partner with K 40.
UPDATE games.players SET matches_played = 10 WHERE player = pg_temp.p('vet');
UPDATE games.hub_index SET hub_index = 1200 WHERE player IN (pg_temp.p('vet'), pg_temp.p('a1'), pg_temp.p('b1'), pg_temp.p('b2'));
INSERT INTO _m VALUES ('k', pg_temp.play('vet', 'a1', 'b1', 'b2', ARRAY[[21,15]]));
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'k'), 'vet'), 10.00, 'per-player K: an established player moves with K 20');
SELECT is(pg_temp.delta((SELECT id FROM _m WHERE k = 'k'), 'a1'), 20.00, 'per-player K: a newcomer moves with K 40');

-- A heavy favourite that drops a set loses a little despite winning.
UPDATE games.hub_index SET hub_index = 1800 WHERE player IN (pg_temp.p('strong1'), pg_temp.p('strong2'));
UPDATE games.hub_index SET hub_index = 1200 WHERE player IN (pg_temp.p('weak1'), pg_temp.p('weak2'));
INSERT INTO _m VALUES ('fav', pg_temp.play('strong1', 'strong2', 'weak1', 'weak2', ARRAY[[21,10],[18,21],[21,12]]));
SELECT ok(pg_temp.delta((SELECT id FROM _m WHERE k = 'fav'), 'strong1') < 0, 'a heavy favourite loses index after a 2:1 win');
SELECT ok(pg_temp.delta((SELECT id FROM _m WHERE k = 'fav'), 'weak1') > 0, 'the underdog gains after taking a set');

-- Unrated matches change nobody.
SELECT pg_temp.hub('weak2') AS before \gset
INSERT INTO _m VALUES ('unrated', pg_temp.play('weak1', 'weak2', 'b1', 'b2', ARRAY[[21,1]], false));
SELECT is(pg_temp.hub('weak2'), :'before'::numeric, 'an unrated match does not change the Hub index');
SELECT is((SELECT count(*)::int FROM games.elo_history WHERE match = (SELECT id FROM _m WHERE k = 'unrated')), 0,
  'an unrated match has no history');

-- Deleting a rated match takes back its effect.
SELECT pg_temp.hub('strong1') + 0 AS s_before, (SELECT matches_played FROM games.players WHERE player = pg_temp.p('strong1')) AS s_played \gset
INSERT INTO _m VALUES ('del', pg_temp.play('strong1', 'strong2', 'weak1', 'weak2', ARRAY[[21,10]]));
DELETE FROM games.match WHERE id = (SELECT id FROM _m WHERE k = 'del');
SELECT is(pg_temp.hub('strong1'), :'s_before'::numeric, 'deleting a match restores the Hub index');
SELECT is((SELECT matches_played FROM games.players WHERE player = pg_temp.p('strong1')), :'s_played'::int,
  'deleting a match restores the match count');

-- Deleting an older match replays everything: later matches were rated on its result.
INSERT INTO games.players (player, gender) VALUES (pg_temp.p('old1'), 'm'), (pg_temp.p('old2'), 'm');
INSERT INTO _m VALUES ('older', pg_temp.play('old1', 'old2', 'weak1', 'weak2', ARRAY[[21,3],[21,4]]));
INSERT INTO _m VALUES ('later', pg_temp.play('weak1', 'weak2', 'b1', 'b2', ARRAY[[21,15]]));
DELETE FROM games.match WHERE id = (SELECT id FROM _m WHERE k = 'older');
SELECT array_agg(pg_temp.hub(k) ORDER BY k) AS after_delete FROM _p \gset
SELECT games.recompute_all_elo_from_scratch();
SELECT is((SELECT array_agg(pg_temp.hub(k) ORDER BY k) FROM _p)::text, :'after_delete',
  'deleting an older match gives the same Hub indexes as a full replay without it');
SELECT is((SELECT count(*)::int FROM games.elo_history WHERE "user" = pg_temp.p('old1')), 0,
  'the deleted older match leaves no history behind');

-------------------------------------------------------------------------------
-- RG changes and start level changes
-------------------------------------------------------------------------------
-- RG shift: man_rg plays once, then his RG index rises by 100.
INSERT INTO _m VALUES ('rg', pg_temp.play('man_rg', 'nobody', 'woman_both', 'man_level', ARRAY[[21,15]]));
SELECT pg_temp.hub('man_rg') AS rg_before \gset
UPDATE games.players SET rg_index = 1600 WHERE player = pg_temp.p('man_rg');
SELECT is(pg_temp.hub('man_rg'), :'rg_before'::numeric + 100, 'RG shift: the Hub index moves by the RG change');
SELECT is((SELECT round(delta)::int FROM games.elo_history WHERE "user" = pg_temp.p('man_rg') AND kind = 'rg_update'), 100,
  'RG shift: recorded as an rg_update history row');

-- A woman's women RG index rising moves her by 60 %: the women gap grows with it.
SELECT pg_temp.hub('woman_both') AS wo_before \gset
UPDATE games.players SET rg_index = 1900 WHERE player = pg_temp.p('woman_both');
SELECT is(pg_temp.hub('woman_both'), :'wo_before'::numeric + 120, 'RG shift: a woman moves with her women RG index');

-- A new start source with the same value (start level 1250 -> RG index 1250) still replays.
INSERT INTO games.players (player, gender, start_level) VALUES (pg_temp.p('flip'), 'm', 'advanced');
INSERT INTO _m VALUES ('flip', pg_temp.play('flip', 'nobody', 'b1', 'b2', ARRAY[[21,15]]));
UPDATE games.hub_index SET hub_index = 9999 WHERE player = pg_temp.p('flip');
UPDATE games.players SET rg_index = 1250 WHERE player = pg_temp.p('flip');
SELECT ok(pg_temp.hub('flip') < 2000, 'a new start source replays even when the start value is unchanged');

-- New start source (start level change after playing): full replay from the new start.
UPDATE games.players SET start_level = 'contender' WHERE player = pg_temp.p('man_level');
SELECT is(pg_temp.hub('man_level'),
  round(1400 + (SELECT sum(delta) FROM games.elo_history WHERE "user" = pg_temp.p('man_level') AND kind = 'match'), 2),
  'start level change after playing: replayed from the new start');

-- A player who never played just gets the new start.
UPDATE games.players SET start_level = 'basic' WHERE player = pg_temp.p('woman_level');
SELECT is(pg_temp.hub('woman_level'), 890.00, 'start level change without matches: new start index (1000 - 110)');

-- The full replay reproduces the incremental result.
SELECT array_agg(pg_temp.hub(k) ORDER BY k) AS before_replay FROM _p \gset
SELECT games.recompute_all_elo_from_scratch();
SELECT is((SELECT array_agg(pg_temp.hub(k) ORDER BY k) FROM _p)::text, :'before_replay',
  'a full replay gives the same Hub indexes');

-------------------------------------------------------------------------------
-- What players see
-------------------------------------------------------------------------------
-- rg_only: listed (one counted match) with an RG shift as the only history.
INSERT INTO games.players (player, gender, rg_index, matches_played) VALUES (pg_temp.p('rg_only'), 'm', 1500, 1);
UPDATE games.players SET rg_index = 1600 WHERE player = pg_temp.p('rg_only');

-- The ranking is for people who build constellations (and game admins); hub_player has no such right.
SELECT tests.create_supabase_user('hub_viewer', 'hub_viewer@hub.local');
SELECT tests.create_supabase_user('hub_hider', 'hub_hider@hub.local');
SELECT tests.create_supabase_user('hub_player', 'hub_player@hub.local');
INSERT INTO public.user_direct_grants("user", kind, key)
VALUES (tests.get_supabase_uid('hub_viewer'), 'perm', 'constellations.use'),
       (tests.get_supabase_uid('hub_hider'), 'perm', 'constellations.use');
UPDATE games.players SET hide_rating = true, matches_played = matches_played
 WHERE player = pg_temp.p('weak1');
UPDATE games.players SET linked_user_id = tests.get_supabase_uid('hub_hider') WHERE player = pg_temp.p('weak1');

SELECT tests.authenticate_as('hub_viewer');
SELECT throws_ok($$ SELECT * FROM games.hub_index $$, '42501', NULL, 'players cannot read the Hub index table');
SELECT throws_ok($$ SELECT old_rating FROM games.elo_history LIMIT 1 $$, '42501', NULL, 'players cannot read history point values');
SELECT lives_ok($$ SELECT direction FROM games.elo_history LIMIT 1 $$, 'players can read the direction of history rows');
SELECT is((SELECT category FROM games.ranking() WHERE player_id = pg_temp.p('a2')), 'women', 'ranking category defaults to Women for women');
SELECT is((SELECT category FROM games.ranking() WHERE player_id = pg_temp.p('a1')), 'open', 'ranking category defaults to Open otherwise');
SELECT is((SELECT ranked FROM games.ranking() WHERE player_id = pg_temp.p('a1')), false, 'fewer than 5 rated matches: provisional');
SELECT ok((SELECT "position" IS NULL AND tier IS NULL FROM games.ranking() WHERE player_id = pg_temp.p('a1')),
  'provisional players have no rank and no tier');
SELECT is((SELECT count(*)::int FROM games.ranking() WHERE player_id = pg_temp.p('weak1')), 0,
  'players who hide their rating are not listed for others');
SELECT is((SELECT form FROM games.ranking() WHERE player_id = pg_temp.p('a1')), 1::smallint,
  'the form arrow points up after winning');
SELECT is((SELECT form FROM games.ranking() WHERE player_id = pg_temp.p('rg_only')), 0::smallint,
  'an RG shift does not count as form');
SELECT is((SELECT count(*)::int FROM games.ranking() WHERE player_id = pg_temp.p('woman_level')), 0,
  'players without a rated match are not listed');
SELECT is((SELECT start_level FROM games.players_public WHERE player = pg_temp.p('man_level')), NULL,
  'players cannot see the start level of others');

SELECT tests.authenticate_as('hub_player');
SELECT throws_ok(format($$ SELECT * FROM games.hub_indexes(ARRAY[%L]::uuid[]) $$, pg_temp.p('a1')), '42501', NULL,
  'players without constellation rights cannot read Hub indexes');
SELECT is((SELECT count(*)::int FROM games.ranking()), 0, 'players without constellation rights see no ranking');
SELECT is((SELECT count(*)::int FROM games.elo_history), 0, 'players without constellation rights see no form arrows');
SELECT is((SELECT count(*)::int FROM games.user_matches WHERE direction_a IS NOT NULL), 0,
  'the match list shows players no form arrows');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
INSERT INTO public.app_config (key, value) VALUES ('ranking_public', 'true')
ON CONFLICT (key) DO UPDATE SET value = excluded.value;
SELECT tests.authenticate_as('hub_player');
SELECT ok((SELECT count(*) > 0 FROM games.ranking()), 'with app_config ranking_public every player sees the ranking');
SELECT ok(games.can_see_ranking(), 'with app_config ranking_public every player may see form arrows');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
DELETE FROM public.app_config WHERE key = 'ranking_public';

SELECT tests.authenticate_as('hub_hider');
SELECT is((SELECT count(*)::int FROM games.ranking() WHERE player_id = pg_temp.p('weak1')), 1,
  'a player who hides still sees their own row');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- Ranked: 5+ rated matches with one in the last 180 days; rank within the category, no tier below 10.
UPDATE games.players SET matches_played = 5 WHERE player IN (pg_temp.p('a1'), pg_temp.p('b1'));
SELECT tests.authenticate_as('hub_viewer');
SELECT ok((SELECT ranked AND "position" IS NOT NULL AND tier IS NULL FROM games.ranking() WHERE player_id = pg_temp.p('a1')),
  'ranked with 5 rated matches; no tier while the category has fewer than 10 ranked players');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- The hidden weak1 is ranked too, but others see positions 1..n without a gap and only count listed players.
UPDATE games.players SET matches_played = 5 WHERE player = pg_temp.p('weak1');
UPDATE games.hub_index SET hub_index = 5000 WHERE player = pg_temp.p('weak1');
SELECT tests.authenticate_as('hub_viewer');
SELECT ok((SELECT min("position") = 1 AND max("position") <= count(*) FROM games.ranking() WHERE category = 'open' AND ranked),
  'a hidden player above everyone leaves no gap in the positions others see');
SELECT is((SELECT DISTINCT ranked_count FROM games.ranking() WHERE category = 'open' AND ranked),
  (SELECT count(*)::int FROM games.ranking() WHERE category = 'open' AND ranked), 'the ranked count only counts listed players');
SELECT tests.authenticate_as('hub_hider');
SELECT ok((SELECT "position" IS NOT NULL AND ranked_count = (SELECT count(*)::int FROM games.ranking() WHERE category = 'open' AND ranked)
              FROM games.ranking() WHERE player_id = pg_temp.p('weak1')),
  'a hidden player sees their place among the listed players and themselves');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- The match count for a rank is a setting.
UPDATE games.elo_config SET ranked_matches = 50 WHERE id = 1;
SELECT tests.authenticate_as('hub_viewer');
SELECT is((SELECT ranked FROM games.ranking() WHERE player_id = pg_temp.p('a1')), false,
  'the rated matches needed for a rank come from elo_config.ranked_matches');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
UPDATE games.elo_config SET ranked_matches = 5 WHERE id = 1;

-- 180-day rule: 5 rated matches, but the last one is older than 180 days.
UPDATE games.players SET matches_played = 5 WHERE player = pg_temp.p('vet');
UPDATE games.match SET created_at = now() - interval '200 days' WHERE id = (SELECT id FROM _m WHERE k = 'k');
SELECT tests.authenticate_as('hub_viewer');
SELECT is((SELECT ranked FROM games.ranking() WHERE player_id = pg_temp.p('vet')), false,
  'no rated match in the last 180 days: provisional');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- Tiers switch on at 10 ranked players in a category.
INSERT INTO games.players (player, gender, matches_played)
SELECT id, 'w', 5 FROM (SELECT gen_random_uuid() AS id FROM generate_series(1, 10)) x;
INSERT INTO games.elo_history (match, "user", old_rating, new_rating, delta, kind)
SELECT (SELECT id FROM _m WHERE k = 'even21'), p.player, 1000, 1001, 1, 'match'
  FROM games.players p WHERE p.gender = 'w' AND p.matches_played = 5;
SELECT tests.authenticate_as('hub_viewer');
SELECT ok((SELECT bool_and(tier BETWEEN 1 AND 5) FROM games.ranking() WHERE category = 'women' AND ranked),
  'with 10 ranked players in a category every ranked player has a tier');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- Formula settings: everyone reads them (start levels), only games.admin changes the women gap.
SELECT tests.create_supabase_user('hub_admin', 'hub_admin@hub.local');
INSERT INTO public.user_direct_grants("user", kind, key) VALUES (tests.get_supabase_uid('hub_admin'), 'perm', 'games.admin');
SELECT tests.authenticate_as('hub_viewer');
SELECT is((SELECT women_gap FROM games.elo_config WHERE id = 1), 250::numeric, 'members read the women gap');
UPDATE games.elo_config SET women_gap = 1 WHERE id = 1;
SELECT throws_ok($$ UPDATE games.elo_config SET k_new = 1 WHERE id = 1 $$, '42501', NULL, 'members cannot change the K factors');
SELECT tests.authenticate_as('hub_admin');
UPDATE games.elo_config SET women_gap = 300 WHERE id = 1;
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT is((SELECT women_gap FROM games.elo_config WHERE id = 1), 300::numeric, 'games.admin changes the women gap, members do not');

-- Constellations: a new guest starts at the index the trainer typed in (no women gap); others can't set one.
SELECT gen_random_uuid() AS typed_guest, gen_random_uuid() AS plain_guest \gset
SELECT tests.authenticate_as('hub_viewer');
SELECT games.add_match_with_sets(:'typed_guest', NULL, pg_temp.p('a1'), NULL, pg_temp.p('b1'), NULL, pg_temp.p('b2'), NULL, '[]'::json,
  player_names => json_build_object(:'typed_guest', 'Typed Guest'), player_genders => json_build_object(:'typed_guest', 'w'),
  player_indexes => json_build_object(:'typed_guest', 1180));
SELECT tests.authenticate_as('hub_player');
SELECT games.add_match_with_sets(
  (SELECT player FROM games.players WHERE linked_user_id = tests.get_supabase_uid('hub_player')), NULL,
  :'plain_guest', NULL, pg_temp.p('b1'), NULL, pg_temp.p('b2'), NULL, '[]'::json,
  player_names => json_build_object(:'plain_guest', 'Plain Guest'),
  player_indexes => json_build_object(:'plain_guest', 2500));
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT is((SELECT round(hub_index) FROM games.hub_index WHERE player = :'typed_guest'), 1180::numeric,
  'a new guest from constellations starts at the typed index, without the women gap');
SELECT is((SELECT start_hub_index FROM games.players WHERE player = :'plain_guest'), NULL,
  'players without constellation rights cannot give a guest a start index');
SELECT games.recompute_all_elo_from_scratch();
SELECT is((SELECT round(hub_index) FROM games.hub_index WHERE player = :'typed_guest'), 1180::numeric,
  'a full replay keeps the typed start index');
SELECT tests.authenticate_as('hub_admin');
SELECT is((SELECT start_level FROM games.players_public WHERE player = pg_temp.p('man_level')), 'contender',
  'games.admin sees start levels');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
