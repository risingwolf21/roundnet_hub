-- Constellations read guests and start levels in the DB instead of loading whole tables into the app.
-- Loading every match row hit PostgREST's 1000-row limit, so guests whose games were past that cut
-- disappeared from the picker. Both functions run as the caller, so the existing RLS still applies.

-- Guest players (no app account) with a name who played at least one match.
CREATE OR REPLACE FUNCTION games.guest_players()
 RETURNS SETOF games.players
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT p.*
  FROM games.players p
  WHERE p.linked_user_id IS NULL
    AND nullif(trim(p.display_name), '') IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM games.match m
      WHERE p.player IN (m.a_player_1, m.a_player_2, m.b_player_1, m.b_player_2)
    )
  ORDER BY p.display_name;
$function$;

-- Start index per level: the 25th / 50th / 75th percentile of this community's RG indexes; 1000 without any.
CREATE OR REPLACE FUNCTION games.start_level_indexes()
 RETURNS TABLE (beginner int, intermediate int, advanced int)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT
    coalesce(round(percentile_cont(0.25) WITHIN GROUP (ORDER BY rg_index))::int, 1000),
    coalesce(round(percentile_cont(0.5) WITHIN GROUP (ORDER BY rg_index))::int, 1000),
    coalesce(round(percentile_cont(0.75) WITHIN GROUP (ORDER BY rg_index))::int, 1000)
  FROM games.players
  WHERE rg_index > 0;
$function$;

REVOKE EXECUTE ON FUNCTION games.guest_players() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION games.start_level_indexes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION games.guest_players() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION games.start_level_indexes() TO authenticated, service_role;
