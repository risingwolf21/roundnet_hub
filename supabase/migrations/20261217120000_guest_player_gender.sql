-- Guests added in constellations can now be created with their gender, so the generator's gender rule
-- and the tenant's gender offsets treat them right (before, every new guest got the column default 'm').
-- Only the new optional player_genders parameter changes; the rest is the body of 20261202140000.

DROP FUNCTION IF EXISTS games.add_match_with_sets(player_1a uuid, player_1a_rating numeric, player_2a uuid, player_2a_rating numeric, player_1b uuid, player_1b_rating numeric, player_2b uuid, player_2b_rating numeric, match_sets json, event uuid, created_by uuid, rated boolean, player_names json, is_public boolean, spezi_set json);

CREATE OR REPLACE FUNCTION games.add_match_with_sets(player_1a uuid, player_1a_rating numeric, player_2a uuid, player_2a_rating numeric, player_1b uuid, player_1b_rating numeric, player_2b uuid, player_2b_rating numeric, match_sets json, event uuid DEFAULT NULL::uuid, created_by uuid DEFAULT NULL::uuid, rated boolean DEFAULT true, player_names json DEFAULT '{}'::json, is_public boolean DEFAULT true, spezi_set json DEFAULT NULL::json, player_genders json DEFAULT '{}'::json)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_match_id uuid;
  v_set_count int := 1;
  v_set_record json;
BEGIN
  -- Auth Check
  IF NOT (coalesce((SELECT public.authorize('event.create.constellations')), false)
          OR coalesce((SELECT public.authorize('constellations.use')), false)) THEN
    IF auth.uid() NOT IN (player_1a, player_2a, player_1b, player_2b)
       AND NOT EXISTS (
         SELECT 1 FROM games.players p
         WHERE p.linked_user_id = auth.uid()
           AND p.player IN (player_1a, player_2a, player_1b, player_2b)
       ) THEN
      RAISE EXCEPTION 'Benutzer muss selbst im Match vorkommen oder autorisiert sein';
    END IF;
  END IF;

  -- Player 1A
  IF player_1a IS NOT NULL AND NOT EXISTS(SELECT 1 FROM games.players WHERE "player" = player_1a) THEN
    INSERT INTO games.players (player, ka_index, display_name, gender, matches_played, effective_rating_cached)
    VALUES (player_1a, player_1a_rating, NULLIF(player_names->>player_1a::text, ''), COALESCE(NULLIF(player_genders->>player_1a::text, ''), 'm'), 0, games.calculate_effective_rating(player_1a_rating, NULL, 0));
  END IF;
  -- Player 2A
  IF player_2a IS NOT NULL AND NOT EXISTS(SELECT 1 FROM games.players WHERE "player" = player_2a) THEN
    INSERT INTO games.players (player, ka_index, display_name, gender, matches_played, effective_rating_cached)
    VALUES (player_2a, player_2a_rating, NULLIF(player_names->>player_2a::text, ''), COALESCE(NULLIF(player_genders->>player_2a::text, ''), 'm'), 0, games.calculate_effective_rating(player_2a_rating, NULL, 0));
  END IF;
  -- Player 1B
  IF player_1b IS NOT NULL AND NOT EXISTS(SELECT 1 FROM games.players WHERE "player" = player_1b) THEN
    INSERT INTO games.players (player, ka_index, display_name, gender, matches_played, effective_rating_cached)
    VALUES (player_1b, player_1b_rating, NULLIF(player_names->>player_1b::text, ''), COALESCE(NULLIF(player_genders->>player_1b::text, ''), 'm'), 0, games.calculate_effective_rating(player_1b_rating, NULL, 0));
  END IF;
  -- Player 2B
  IF player_2b IS NOT NULL AND NOT EXISTS(SELECT 1 FROM games.players WHERE "player" = player_2b) THEN
    INSERT INTO games.players (player, ka_index, display_name, gender, matches_played, effective_rating_cached)
    VALUES (player_2b, player_2b_rating, NULLIF(player_names->>player_2b::text, ''), COALESCE(NULLIF(player_genders->>player_2b::text, ''), 'm'), 0, games.calculate_effective_rating(player_2b_rating, NULL, 0));
  END IF;

  -- Match Creation
  INSERT INTO games.match (a_player_1, a_player_2, b_player_1, b_player_2, event, created_by, rated, is_public)
  VALUES (player_1a, player_2a, player_1b, player_2b, event, COALESCE(created_by, auth.uid()), rated, is_public)
  RETURNING id INTO v_match_id;

  -- Normal Sets Insertion
  FOR v_set_record IN SELECT * FROM json_array_elements(match_sets) LOOP
    INSERT INTO games.sets(match, set_number, team_a_score, team_b_score)
    VALUES (v_match_id, v_set_count, (v_set_record->>'team_a_score')::numeric, (v_set_record->>'team_b_score')::numeric);
    v_set_count := v_set_count + 1;
  END LOOP;

  -- Spezi Set Insertion (optional)
  IF spezi_set IS NOT NULL THEN
    INSERT INTO games.sets(match, set_number, team_a_score, team_b_score, type, set_awarded)
    VALUES (
      v_match_id,
      v_set_count,
      (spezi_set->>'team_a_score')::numeric,
      (spezi_set->>'team_b_score')::numeric,
      'spezi',
      (spezi_set->>'set_awarded')::boolean
    );
  END IF;

  RETURN v_match_id;
END;$function$;

REVOKE EXECUTE ON FUNCTION games.add_match_with_sets(player_1a uuid, player_1a_rating numeric, player_2a uuid, player_2a_rating numeric, player_1b uuid, player_1b_rating numeric, player_2b uuid, player_2b_rating numeric, match_sets json, event uuid, created_by uuid, rated boolean, player_names json, is_public boolean, spezi_set json, player_genders json) FROM public, anon;
GRANT EXECUTE ON FUNCTION games.add_match_with_sets(player_1a uuid, player_1a_rating numeric, player_2a uuid, player_2a_rating numeric, player_1b uuid, player_1b_rating numeric, player_2b uuid, player_2b_rating numeric, match_sets json, event uuid, created_by uuid, rated boolean, player_names json, is_public boolean, spezi_set json, player_genders json) TO authenticated, service_role;
