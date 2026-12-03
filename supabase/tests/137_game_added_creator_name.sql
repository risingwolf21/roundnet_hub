-- 137_game_added_creator_name.sql
-- The "new game" notification names the creator (20261203180000_game_added_creator_name.sql), in the recipient's
-- language; without a known creator the generic text stays.
BEGIN;
SELECT plan(3);

SELECT tests.authenticate_as_service_role();

UPDATE public."user" SET "displayName" = 'Gina Creator' WHERE id = tests.get_supabase_uid('user_1a');
UPDATE public."user" SET language = 'de' WHERE id = tests.get_supabase_uid('user_1b');
UPDATE public."user" SET language = 'en' WHERE id = tests.get_supabase_uid('user_1c');

INSERT INTO games.players (linked_user_id)
SELECT u.id FROM unnest(ARRAY[tests.get_supabase_uid('user_1a'), tests.get_supabase_uid('user_1b'),
                              tests.get_supabase_uid('user_1c')]) AS u(id)
WHERE NOT EXISTS (SELECT 1 FROM games.players p WHERE p.linked_user_id = u.id);

INSERT INTO games.players (player, display_name) VALUES ('00000000-0000-0000-0000-0000000001a1', 'gc guest');

CREATE TEMP TABLE gc_match AS
WITH m AS (
  INSERT INTO games.match (a_player_1, a_player_2, b_player_1, b_player_2)
  SELECT (SELECT player FROM games.players WHERE linked_user_id = tests.get_supabase_uid('user_1a')),
         (SELECT player FROM games.players WHERE linked_user_id = tests.get_supabase_uid('user_1b')),
         (SELECT player FROM games.players WHERE linked_user_id = tests.get_supabase_uid('user_1c')),
         '00000000-0000-0000-0000-0000000001a1'
  RETURNING id
) SELECT id FROM m;

-- Only read what the direct calls below create.
DELETE FROM notifications.notifications WHERE topic = 'game.added';

SELECT notifications.notify_game_added((SELECT id FROM gc_match), tests.get_supabase_uid('user_1a'));

SELECT is(
  (SELECT body FROM notifications.notifications WHERE topic = 'game.added' AND "user" = tests.get_supabase_uid('user_1b')),
  '🤾 Gina Creator hat ein neues Spiel mit dir erstellt 🤾', 'a German recipient reads who created the game');
SELECT is(
  (SELECT body FROM notifications.notifications WHERE topic = 'game.added' AND "user" = tests.get_supabase_uid('user_1c')),
  '🤾 Gina Creator created a new match with you 🤾', 'an English recipient reads who created the game');
DELETE FROM notifications.notifications WHERE topic = 'game.added';

SELECT notifications.notify_game_added((SELECT id FROM gc_match), NULL);
SELECT is(
  (SELECT body FROM notifications.notifications WHERE topic = 'game.added' AND "user" = tests.get_supabase_uid('user_1b')),
  '🤾 Es wurde ein neues Spiel mit dir hinzugefügt 🤾', 'without a creator the generic text stays');

SELECT * FROM finish();
ROLLBACK;
