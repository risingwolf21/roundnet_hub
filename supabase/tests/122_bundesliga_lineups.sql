-- Tests for published Bundesliga lineups (20261129140000_bundesliga_lineups).
--
-- Only a captain (permission bundesliga.captain) whose RG ID is on the team's roster may publish;
-- only the team's own players read it; the nightly replace_league keeps the published lineup.

BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(10);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT bundesliga.activate_season('1-lineup-liga', 'Lineup Liga',
  '[{"name":"1. Bundesliga","sort":1,"teams_page_id":"9701","schedule_slug":null}]'::jsonb);

CREATE FUNCTION pg_temp.league() RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT l.id FROM bundesliga.leagues l JOIN bundesliga.seasons s ON s.id = l.season_id
  WHERE s.tournament_slug = '1-lineup-liga' $$;

CREATE FUNCTION pg_temp.league_data() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{
  "teams": [
    {"team_id":"1","team_version_id":"11","name":"KA-Boom","logo_url":null,"rgx_total":11640},
    {"team_id":"2","team_version_id":"22","name":"Heidelberg","logo_url":null,"rgx_total":10000}],
  "players": [
    {"team_id":"1","player_id":"221","name":"Sarah","gender":"female","rg_index":1615,"avatar_url":null,"pro":false},
    {"team_id":"2","player_id":"7","name":"Tom","gender":"male","rg_index":1500,"avatar_url":null,"pro":false}],
  "matchdays": [{"matchday_id":"110","number":1}],
  "groups": [{"group_id":"656","matchday_id":"110","name":"Gruppe A","play_date":"2027-03-14","city":"Karlsruhe"}],
  "encounters": [{"game_id":"419767","group_id":"656","team1_id":"2","team2_id":"1","boards1":null,"boards2":null,"sets1":null,"sets2":null,"winner":null}],
  "standings": []
}'::jsonb $$;

SELECT bundesliga.replace_league(pg_temp.league(), pg_temp.league_data());

-- user_1a: captain, on team 1's roster (SAR221). user_2a: on team 2's roster (TOM7), no permission.
UPDATE games.players SET rg_id = 'SAR221' WHERE linked_user_id = tests.get_supabase_uid('user_1a');
UPDATE games.players SET rg_id = 'TOM7' WHERE linked_user_id = tests.get_supabase_uid('user_2a');
INSERT INTO public.user_direct_grants("user", kind, key)
VALUES (tests.get_supabase_uid('user_1a')::text, 'perm', 'bundesliga.captain')
ON CONFLICT DO NOTHING;
SELECT public.refresh_user_grants(tests.get_supabase_uid('user_1a')::text);

-- Without the permission nobody publishes.
SELECT tests.authenticate_as('user_2a');
SELECT throws_ok(
  $$ SELECT bundesliga.publish_lineup(pg_temp.league(), '656', '2', '{}'::jsonb) $$,
  '42501', NULL, 'a player without bundesliga.captain cannot publish');
SELECT throws_ok(
  $$ INSERT INTO bundesliga.lineups(league_id, pz_group_id, pz_team_id, lineups) VALUES (pg_temp.league(), '656', '2', '{}') $$,
  '42501', NULL, 'nobody writes the table directly');

-- A captain publishes only for their own team.
SELECT tests.authenticate_as('user_1a');
SELECT throws_ok(
  $$ SELECT bundesliga.publish_lineup(pg_temp.league(), '656', '2', '{}'::jsonb) $$,
  '42501', NULL, 'a captain cannot publish for a team whose roster does not list them');
SELECT isnt(
  bundesliga.publish_lineup(pg_temp.league(), '656', '1', '{"2":{"open1":["221",null]}}'::jsonb),
  NULL, 'a captain publishes the lineup of their own team');
SELECT lives_ok(
  $$ SELECT bundesliga.publish_lineup(pg_temp.league(), '656', '1', '{"2":{"open1":["221","8"]}}'::jsonb) $$,
  'publishing again replaces the lineup');

-- The team's players read it, other players do not.
SELECT is(
  (SELECT lineups -> '2' -> 'open1' FROM bundesliga.lineups WHERE league_id = pg_temp.league() AND pz_team_id = '1'),
  '["221", "8"]'::jsonb, 'the team reads the latest published lineup');
SELECT is(
  (SELECT published_by FROM bundesliga.lineups WHERE league_id = pg_temp.league() AND pz_team_id = '1'),
  tests.get_supabase_uid('user_1a'), 'the lineup records who published it');
SELECT tests.authenticate_as('user_2a');
SELECT is(
  (SELECT count(*)::int FROM bundesliga.lineups WHERE league_id = pg_temp.league()),
  0, 'players of another team do not see the lineup');
RESET ROLE;

-- The nightly refresh re-creates groups and encounters; the lineup stays.
SELECT bundesliga.replace_league(pg_temp.league(), pg_temp.league_data() - 'players');
SELECT is(
  (SELECT count(*)::int FROM bundesliga.lineups WHERE league_id = pg_temp.league()),
  1, 'replace_league keeps published lineups');

SELECT is(
  (SELECT count(*)::int FROM public.permissions WHERE name = 'bundesliga.captain'),
  1, 'the captain permission exists');

SELECT * FROM finish();
ROLLBACK;
