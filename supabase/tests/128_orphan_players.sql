-- Deleting an account drops its player row unless it has played (20261202120000_orphan_players.sql).
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(3);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT tests.create_supabase_user('op_unplayed', 'op_unplayed@op-test.local');
SELECT tests.create_supabase_user('op_played', 'op_played@op-test.local');

INSERT INTO games.players (linked_user_id)
SELECT u.id FROM auth.users u
WHERE u.email LIKE '%@op-test.local'
  AND NOT EXISTS (SELECT 1 FROM games.players p WHERE p.linked_user_id = u.id);

CREATE TEMP TABLE op_ids AS
SELECT u.email, p.player FROM auth.users u JOIN games.players p ON p.linked_user_id = u.id
WHERE u.email LIKE '%@op-test.local';

INSERT INTO games.players (player, display_name) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'op guest 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'op guest 2'),
  ('00000000-0000-0000-0000-0000000000a3', 'op guest 3');
INSERT INTO games.match (a_player_1, a_player_2, b_player_1, b_player_2)
SELECT player, '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
       '00000000-0000-0000-0000-0000000000a3'
FROM op_ids WHERE email = 'op_played@op-test.local';

-- The match above queued notifications for the played account; those block deleting the user.
DELETE FROM notifications.notification_outbox WHERE "user" IN (SELECT id FROM auth.users WHERE email LIKE '%@op-test.local');
DELETE FROM notifications.notifications WHERE "user" IN (SELECT id FROM auth.users WHERE email LIKE '%@op-test.local');
DELETE FROM public.user WHERE email LIKE '%@op-test.local';
DELETE FROM auth.identities WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE '%@op-test.local');
DELETE FROM auth.users WHERE email LIKE '%@op-test.local';

SELECT is((SELECT count(*) FROM games.players WHERE player = (SELECT player FROM op_ids WHERE email = 'op_unplayed@op-test.local')),
  0::bigint, 'a deleted account that never played leaves no "Unknown" player behind');
SELECT is((SELECT count(*) FROM games.players WHERE player = (SELECT player FROM op_ids WHERE email = 'op_played@op-test.local')),
  1::bigint, 'a deleted account with matches keeps its player row');
SELECT is((SELECT count(*) FROM games.players WHERE display_name LIKE 'op guest %'),
  3::bigint, 'guests stay untouched');

SELECT * FROM finish();
ROLLBACK;
