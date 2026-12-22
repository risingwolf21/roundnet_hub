-- 143_signup_rg_id.sql
-- The RG ID entered on the sign-up form arrives as auth metadata and lands on the new player row
-- (20261208090000_signup_rg_id); a malformed one is ignored instead of failing the sign-up.
BEGIN;
SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- Record the calls instead of sending HTTP requests (rolled back at the end).
CREATE TEMP TABLE calls(fn text, body jsonb);
CREATE OR REPLACE FUNCTION public.invoke_edge_function(p_function_name text, p_body jsonb DEFAULT '{}'::jsonb, p_timeout_ms integer DEFAULT 5000)
RETURNS bigint LANGUAGE sql AS $$ INSERT INTO pg_temp.calls VALUES (p_function_name, p_body); SELECT 1::bigint $$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-0000000000b1', 'rg_ok@test.com', '{"name": "Rg Ok", "rg_id": " sar221 "}'),
  ('00000000-0000-0000-0000-0000000000b2', 'rg_bad@test.com', '{"name": "Rg Bad", "rg_id": "https://playerzone"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'rg_none@test.com', '{"name": "Rg None"}'),
  ('00000000-0000-0000-0000-0000000000b4', 'level_ok@test.com', '{"name": "Level Ok", "start_level": "advanced"}'),
  ('00000000-0000-0000-0000-0000000000b5', 'level_bad@test.com', '{"name": "Level Bad", "start_level": "pro"}'),
  ('00000000-0000-0000-0000-0000000000b6', 'level_new@test.com', '{"name": "Level New", "start_level": "beginner"}');

SELECT is(
  (SELECT rg_id FROM games.players WHERE linked_user_id = '00000000-0000-0000-0000-0000000000b1'),
  'SAR221', 'sign-up with an RG ID saves it normalised on the player');

SELECT is(
  (SELECT body->>'rg_id' FROM pg_temp.calls WHERE fn = 'fetch-player-info'
     AND body->>'player' = (SELECT player::text FROM games.players WHERE linked_user_id = '00000000-0000-0000-0000-0000000000b1')),
  'SAR221', 'and fetches the rating from the Playerzone');

SELECT is(
  (SELECT rg_id FROM games.players WHERE linked_user_id = '00000000-0000-0000-0000-0000000000b2'),
  NULL, 'a malformed RG ID is ignored, the account is still created');

SELECT is(
  (SELECT rg_id FROM games.players WHERE linked_user_id = '00000000-0000-0000-0000-0000000000b3'),
  NULL, 'sign-up without an RG ID leaves it empty');

-- The start level (20261217150000_hidden_hub_index) sets where the Hub index starts.
SELECT is(
  (SELECT start_level FROM games.players WHERE linked_user_id = '00000000-0000-0000-0000-0000000000b4'),
  'advanced', 'sign-up with a start level saves it on the player');
SELECT is(
  (SELECT round(s.hub_index)::int FROM games.players p JOIN games.hub_index s ON s.player = p.player
    WHERE p.linked_user_id = '00000000-0000-0000-0000-0000000000b4'),
  1250, 'and the Hub index starts at that RG division');
SELECT is(
  (SELECT start_level FROM games.players WHERE linked_user_id = '00000000-0000-0000-0000-0000000000b5'),
  NULL, 'an unknown start level is ignored, the account is still created');
SELECT is(
  (SELECT start_level FROM games.players WHERE linked_user_id = '00000000-0000-0000-0000-0000000000b6'),
  'beginner', 'sign-up as a beginner without a tournament saves the level');

SELECT * FROM finish();
ROLLBACK;
