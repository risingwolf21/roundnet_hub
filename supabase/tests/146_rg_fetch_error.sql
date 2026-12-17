-- 146_rg_fetch_error.sql
-- Why the last Playerzone lookup failed (20261217080000_rg_fetch_error): only the edge function
-- (service_role) writes it, users see it on their own player and clear it by changing their RG ID.
BEGIN;
SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- No HTTP requests from the rg_id trigger (rolled back at the end).
CREATE OR REPLACE FUNCTION public.invoke_edge_function(p_function_name text, p_body jsonb DEFAULT '{}'::jsonb, p_timeout_ms integer DEFAULT 5000)
RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-0000000000c1', 'rg_err@test.com', '{"name": "Rg Err"}');
UPDATE games.players SET rg_id = 'ERR1', rg_fetch_error = 'not_found', rg_index = 1500, hide_rating = true
WHERE linked_user_id = '00000000-0000-0000-0000-0000000000c1';

SELECT throws_ok(
  $$ UPDATE games.players SET rg_fetch_error = 'whatever' WHERE linked_user_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23514', NULL, 'rg_fetch_error only takes the edge function''s codes');

SELECT set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  (SELECT rg_fetch_error FROM games.players_public WHERE player = (SELECT player FROM games.players WHERE linked_user_id = auth.uid())),
  'not_found', 'the user sees the lookup error on their player');

-- Users created since 20260429053301 have their own player id, linked by linked_user_id.
SELECT isnt(
  (SELECT player FROM games.players WHERE linked_user_id = auth.uid()), auth.uid(),
  'a new user''s player id differs from the user id');

SELECT is(
  (SELECT rg_index FROM games.players_public WHERE linked_user_id = auth.uid()),
  1500::numeric, 'the user still sees their own hidden index');

SELECT throws_ok(
  $$ UPDATE games.players SET rg_fetch_error = NULL WHERE linked_user_id = auth.uid() $$,
  '42501', NULL, 'users cannot clear the error themselves');

WITH u AS (UPDATE games.players SET gender = 'w' WHERE linked_user_id = auth.uid() RETURNING rg_fetch_error)
SELECT is(rg_fetch_error, 'not_found', 'other changes keep the error') FROM u;

WITH u AS (UPDATE games.players SET rg_id = 'err1' WHERE linked_user_id = auth.uid() RETURNING rg_fetch_error)
SELECT is(rg_fetch_error, 'not_found', 're-saving the same RG ID keeps it until the lookup answers') FROM u;

WITH u AS (UPDATE games.players SET rg_id = 'ERR2' WHERE linked_user_id = auth.uid() RETURNING rg_fetch_error)
SELECT is(rg_fetch_error, NULL, 'a new RG ID clears the error') FROM u;

SELECT * FROM finish();
ROLLBACK;
