-- The "new game" notification names who created the match ("Karl hat ein neues Spiel mit dir erstellt").
-- Without a known creator (e.g. a match inserted by the service role) the previous text is kept.

CREATE OR REPLACE FUNCTION notifications.notify_game_added(p_match uuid, p_actor uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare
  v_topic  text := 'game.added';
  v_url    text := '/matches/' || p_match::text;
  v_body   text := '🤾 Es wurde ein neues Spiel mit dir hinzugefügt 🤾';
  v_body_en text := '🤾 A new match with you has been added 🤾';
  v_actor_name text;
  v_title  text;
  v_team_a_name text;
  v_team_b_name text;
  v_recipients uuid[];
begin

  select "team_a_name", "team_b_name" into v_team_a_name, v_team_b_name from "games"."match" where id = p_match;

  v_title := v_team_a_name || ' vs. ' || v_team_b_name;

  select coalesce(u."displayName", u."name") into v_actor_name from public."user" u where u.id = p_actor;
  if v_actor_name is not null then
    v_body    := '🤾 ' || v_actor_name || ' hat ein neues Spiel mit dir erstellt 🤾';
    v_body_en := '🤾 ' || v_actor_name || ' created a new match with you 🤾';
  end if;

  v_recipients := array(
    with match_players as (
      select unnest(array[a_player_1, a_player_2, b_player_1, b_player_2]) as uid
      from games."match" where id = p_match
    ),
    rec as (
      select distinct uid from match_players
      where uid is not null and uid::text <> coalesce(p_actor::text,'')
    )
    -- Recipients are users: the player's linked account (player ids no longer equal user ids).
    select distinct p.linked_user_id
      from rec ap
      join games.players p on p.player = ap.uid
      where p.linked_user_id IS NOT NULL
        AND (p_actor is null or p.linked_user_id <> p_actor)
  );

  IF array_length(v_recipients, 1) IS NULL THEN
    RETURN NULL;
  END IF;

  return notifications.notify_emit(
    v_recipients,
    v_topic,
    v_title,
    v_body,
    jsonb_build_object('match', p_match, 'url', v_url),
    'game',
    p_match,
    'normal',
    'game',
    p_match,
    null,
    v_body_en
  );
end;$function$;
