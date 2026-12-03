-- Published Bundesliga lineups: a captain plans a match day in the planner (on their device) and
-- publishes it here, so every player of the team sees which games they play, with whom, against whom. Only the
-- team's own players read it.
--
-- One row per team and match-day group. `lineups` is { "<opponent pz_team_id>": { "open1": ["221", "7"],
-- "open2": […], "women": […], "mixed1": […], "mixed2": […] } } with bundesliga.team_players ids
-- (null = empty seat), the planner's own Lineup shape.
--
-- No foreign key to md_groups: replace_league re-creates the groups every night. The row goes with
-- its team or league.

INSERT INTO public.permissions (name, description)
VALUES ('bundesliga.captain', 'Erlaubt, die Bundesliga-Aufstellung des eigenen Teams für alle Spieler zu veröffentlichen.')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE bundesliga.lineups (
  league_id    bigint NOT NULL,
  pz_group_id  text NOT NULL,
  pz_team_id   text NOT NULL,
  lineups      jsonb NOT NULL CHECK (jsonb_typeof(lineups) = 'object'),
  published_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  PRIMARY KEY (league_id, pz_group_id, pz_team_id),
  FOREIGN KEY (league_id, pz_team_id) REFERENCES bundesliga.teams (league_id, pz_team_id) ON DELETE CASCADE
);

-- True when the caller's RG ID ("SAR221" → player 221) is on the team's roster.
CREATE OR REPLACE FUNCTION bundesliga.is_on_roster(p_league_id bigint, p_team_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM games.players p
    JOIN bundesliga.team_players tp ON tp.pz_player_id = substring(p.rg_id from '[0-9]+')
    WHERE p.linked_user_id = auth.uid()
      AND tp.league_id = p_league_id
      AND tp.pz_team_id = p_team_id
  );
$$;
REVOKE ALL ON FUNCTION bundesliga.is_on_roster(bigint, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION bundesliga.is_on_roster(bigint, text) TO authenticated;

-- Only the team's own players read its lineup (not other teams); writes only through publish_lineup.
ALTER TABLE bundesliga.lineups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bundesliga.lineups FROM anon, authenticated;
GRANT SELECT ON bundesliga.lineups TO authenticated;
GRANT ALL ON bundesliga.lineups TO service_role;
CREATE POLICY "lineups read by team" ON bundesliga.lineups FOR SELECT TO authenticated
  USING ((SELECT bundesliga.is_on_roster(league_id, pz_team_id)));
CREATE POLICY guests_blocked ON bundesliga.lineups AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (SELECT public.is_guest())) WITH CHECK (NOT (SELECT public.is_guest()));

-- A captain (permission bundesliga.captain) publishes the lineup of a team whose roster lists their
-- RG ID ("SAR221" → player 221). Publishing again replaces it.
CREATE OR REPLACE FUNCTION bundesliga.publish_lineup(p_league_id bigint, p_group_id text, p_team_id text, p_lineups jsonb)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_at timestamptz;
BEGIN
  IF NOT coalesce(public.authorize('bundesliga.captain'), false) THEN
    RAISE EXCEPTION 'Keine Berechtigung, Aufstellungen zu veröffentlichen.' USING errcode = '42501';
  END IF;
  IF NOT bundesliga.is_on_roster(p_league_id, p_team_id) THEN
    RAISE EXCEPTION 'Du stehst nicht im Kader dieses Teams.' USING errcode = '42501';
  END IF;

  INSERT INTO bundesliga.lineups (league_id, pz_group_id, pz_team_id, lineups, published_at, published_by)
  VALUES (p_league_id, p_group_id, p_team_id, p_lineups, now(), auth.uid())
  ON CONFLICT (league_id, pz_group_id, pz_team_id) DO UPDATE
    SET lineups = excluded.lineups, published_at = excluded.published_at, published_by = excluded.published_by
  RETURNING published_at INTO v_at;
  RETURN v_at;
END;
$$;

REVOKE ALL ON FUNCTION bundesliga.publish_lineup(bigint, text, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION bundesliga.publish_lineup(bigint, text, text, jsonb) TO authenticated;
