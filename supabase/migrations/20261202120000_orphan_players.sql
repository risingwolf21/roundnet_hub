-- Nameless "Unknown" entries in the match player picker.
--
-- games.players.linked_user_id references auth.users ON DELETE SET NULL. Deleting an account
-- therefore left its player row behind as a guest without a name (Munich: 125 accounts created
-- on 2026-11-01 and deleted on 2026-11-12). The picker lists every unlinked row as a guest, so
-- each one showed up as "Unknown".
--
-- 1. Legacy accounts (player id = user id) whose row was never linked: link it, so the picker
--    shows the account once with its rating instead of an extra "Unknown" guest.
UPDATE games.players p
SET linked_user_id = p.player
WHERE p.linked_user_id IS NULL
  AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.player)
  AND NOT EXISTS (SELECT 1 FROM games.players q WHERE q.linked_user_id = p.player);

-- 2. Remove existing orphans: unlinked, nameless, never played. Named guests and anything with
--    match or Elo history stay.
DELETE FROM games.players p
WHERE p.linked_user_id IS NULL
  AND p.display_name IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM games.match m
    WHERE p.player IN (m.a_player_1, m.a_player_2, m.b_player_1, m.b_player_2)
  )
  AND NOT EXISTS (SELECT 1 FROM games.elo_history h WHERE h."user" = p.player);

-- 3. From now on: when an account is deleted, drop its player row if it never played.
CREATE OR REPLACE FUNCTION games.trg_drop_unplayed_orphan_player()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  DELETE FROM games.players p
  WHERE p.player = NEW.player
    AND NOT EXISTS (
      SELECT 1 FROM games.match m
      WHERE p.player IN (m.a_player_1, m.a_player_2, m.b_player_1, m.b_player_2)
    )
    AND NOT EXISTS (SELECT 1 FROM games.elo_history h WHERE h."user" = p.player);
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION games.trg_drop_unplayed_orphan_player() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_drop_unplayed_orphan_player
AFTER UPDATE OF linked_user_id ON games.players
FOR EACH ROW
WHEN (OLD.linked_user_id IS NOT NULL AND NEW.linked_user_id IS NULL)
EXECUTE FUNCTION games.trg_drop_unplayed_orphan_player();
