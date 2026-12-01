-- The daily Playerzone refresh (20261201180000_fetch_all_player_infos_rg_id) calls
-- fetch-player-info with rg_id, and only for players that have one.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(2);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- Record the calls instead of sending HTTP requests (rolled back at the end).
CREATE TEMP TABLE calls(fn text, body jsonb);
CREATE OR REPLACE FUNCTION public.invoke_edge_function(p_function_name text, p_body jsonb DEFAULT '{}'::jsonb, p_timeout_ms integer DEFAULT 5000)
RETURNS bigint LANGUAGE sql AS $$ INSERT INTO pg_temp.calls VALUES (p_function_name, p_body); SELECT 1::bigint $$;

INSERT INTO games.players(player, rg_id) VALUES
  ('fa000000-0000-0000-0000-000000000001', 'FAP4242'),
  ('fa000000-0000-0000-0000-000000000002', NULL);

SELECT games.fetch_all_player_infos_from_pz();

SELECT is((SELECT count(*)::int FROM pg_temp.calls WHERE body->>'player' = 'fa000000-0000-0000-0000-000000000002'), 0,
  'players without an RG ID are skipped');
SELECT is((SELECT body FROM pg_temp.calls WHERE fn = 'fetch-player-info' AND body->>'player' = 'fa000000-0000-0000-0000-000000000001'),
  '{"rg_id":"FAP4242","player":"fa000000-0000-0000-0000-000000000001"}'::jsonb, 'the edge function gets rg_id and player');

SELECT * FROM finish();
ROLLBACK;
