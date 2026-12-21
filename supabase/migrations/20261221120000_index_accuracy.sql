-- The Hub index should show true strength (docs/adr/0003): checked against 23,000 RG matches of all divisions.
-- 1. RG resets an index after 18 months without a tournament: keep the last one instead of 1200.
-- 2. New start level "beginner" (no tournament yet) = 800.
-- 3. RG's Elo scale (275 on the team average instead of 400), K 20 from the start for RG players.
-- 4. The women gap grows with the women index instead of being 250 for everyone.
--
-- This migration does not replay existing matches: run `select games.recompute_all_elo_from_scratch();`
-- per tenant after the release (Karl's go). Any later full replay uses the new formula too, e.g. when the
-- daily refresh finds the last RG index of a player who already has matches.

-- ---------------------------------------------------------------------------------------------
-- 1. Last RG index
-- ---------------------------------------------------------------------------------------------
alter table games.players
  -- the last index RG showed, only set while RG shows none (written by the trigger below or, for
  -- resets before the player joined, by the fetch-player-info edge function)
  add column last_rg_index numeric check (last_rg_index > 0);

create or replace function games.trg_players_rg_last_index()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.rg_index > 0
     or new.rg_id is distinct from old.rg_id
     or new.gender is distinct from old.gender then
    -- A current index, another person or the other RG ranking (open / women).
    new.last_rg_index := null;
  elsif old.rg_index > 0 then
    new.last_rg_index := old.rg_index;
  end if;
  return new;
end;
$$;
revoke execute on function games.trg_players_rg_last_index() from public, anon, authenticated;

-- Runs after trg_players_reset_rg_data (alphabetical), which normalises the RG ID.
create trigger trg_players_rg_last_index
  before update of rg_index, rg_id, gender on games.players
  for each row execute function games.trg_players_rg_last_index();

create or replace function games.known_rg_index(p_rg_index numeric, p_last_rg_index numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when p_rg_index > 0 then p_rg_index else p_last_rg_index end;
$$;

create or replace view games.players_public with (security_invoker = on) as
select player,
       gender,
       rg_id,
       rg_link,
       rg_avatar_url,
       pro_status,
       case when hide_rating and (auth.uid() <> coalesce(linked_user_id, player)) then null::numeric else rg_index end as rg_index,
       hide_rating,
       rg_fetch_error,
       linked_user_id,
       case when auth.uid() = coalesce(linked_user_id, player) or (select public.authorize('games.admin'))
            then start_level end as start_level,
       games.ranking_category_of(ranking_category, gender) as ranking_category,
       case when hide_rating and (auth.uid() <> coalesce(linked_user_id, player)) then null::numeric else last_rg_index end as last_rg_index
  from games.players p;

-- ---------------------------------------------------------------------------------------------
-- 2. Start level "beginner"
-- ---------------------------------------------------------------------------------------------
alter table games.players
  drop constraint players_start_level_check,
  add constraint players_start_level_check check (start_level in ('beginner', 'basic', 'intermediate', 'advanced', 'contender'));

create or replace function games.division_value(p_level text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  -- Roundnet Germany's RGX start values per division; no division = 1200. 'beginner' (no tournament
  -- yet) is our own estimate below Basic.
  select case p_level
    when 'beginner' then 800
    when 'basic' then 1000
    when 'intermediate' then 1100
    when 'advanced' then 1250
    when 'contender' then 1400
    else 1200
  end::numeric;
$$;

-- Same functions as before, plus the new level.
create or replace function public.trg_handle_new_auth_user()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$declare
  v_name    text;
  v_display text;
  v_lang    text;
  v_rg_id   text;
  v_level   text;
begin
  v_name    := coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'displayName', 'Anonymous');
  v_display := coalesce(new.raw_user_meta_data->>'displayName', v_name);

  -- Only the two supported languages are accepted; anything else falls back to German.
  v_lang := case when new.raw_user_meta_data->>'language' = 'en' then 'en' else 'de' end;

  insert into public."user"("id","displayName","email","name","language")
  values (new.id, v_display, coalesce(new.email, ''), v_name, v_lang)
  on conflict ("id") do nothing;

  -- The player row was created by trg_user_to_player on the insert above.
  v_rg_id := upper(btrim(new.raw_user_meta_data->>'rg_id'));
  if v_rg_id ~ '^[A-Z]{3}[0-9]+$' then
    update games.players set rg_id = v_rg_id where linked_user_id = new.id;
  end if;

  v_level := new.raw_user_meta_data->>'start_level';
  if v_level in ('beginner', 'basic', 'intermediate', 'advanced', 'contender') then
    update games.players set start_level = v_level where linked_user_id = new.id;
  end if;

  return new;
end;$function$;

create or replace function games.add_match_with_sets(
  player_1a uuid, player_1a_level text,
  player_2a uuid, player_2a_level text,
  player_1b uuid, player_1b_level text,
  player_2b uuid, player_2b_level text,
  match_sets json,
  event uuid default null,
  created_by uuid default null,
  rated boolean default true,
  player_names json default '{}'::json,
  is_public boolean default true,
  spezi_set json default null,
  player_genders json default '{}'::json,
  player_indexes json default '{}'::json
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match_id uuid;
  v_set_count int := 1;
  v_set_record json;
  v_guest record;
  v_constellations boolean := coalesce((select public.authorize('event.create.constellations')), false)
                              or coalesce((select public.authorize('constellations.use')), false);
  v_index numeric;
begin
  if not v_constellations then
    if auth.uid() not in (player_1a, player_2a, player_1b, player_2b)
       and not exists (
         select 1 from games.players p
          where p.linked_user_id = auth.uid()
            and p.player in (player_1a, player_2a, player_1b, player_2b)
       ) then
      raise exception 'Benutzer muss selbst im Match vorkommen oder autorisiert sein';
    end if;
  end if;

  for v_guest in
    select * from (values (player_1a, player_1a_level), (player_2a, player_2a_level),
                          (player_1b, player_1b_level), (player_2b, player_2b_level)) v(id, level)
  loop
    if v_guest.id is not null and not exists (select 1 from games.players where player = v_guest.id) then
      -- Only people who build constellations may give a guest a start index.
      v_index := case when v_constellations and (player_indexes ->> v_guest.id::text) ~ '^\d{1,4}(\.\d+)?$'
                      then (player_indexes ->> v_guest.id::text)::numeric end;
      insert into games.players (player, display_name, gender, start_level, start_hub_index, matches_played)
      values (v_guest.id, nullif(player_names ->> v_guest.id::text, ''),
              coalesce(nullif(player_genders ->> v_guest.id::text, ''), 'm'),
              case when v_guest.level in ('beginner', 'basic', 'intermediate', 'advanced', 'contender') then v_guest.level end,
              case when v_index between 0 and 3000 then v_index end, 0);
    end if;
  end loop;

  insert into games.match (a_player_1, a_player_2, b_player_1, b_player_2, event, created_by, rated, is_public)
  values (player_1a, player_2a, player_1b, player_2b, event, coalesce(created_by, auth.uid()), rated, is_public)
  returning id into v_match_id;

  for v_set_record in select * from json_array_elements(match_sets) loop
    insert into games.sets (match, set_number, team_a_score, team_b_score)
    values (v_match_id, v_set_count, (v_set_record ->> 'team_a_score')::numeric, (v_set_record ->> 'team_b_score')::numeric);
    v_set_count := v_set_count + 1;
  end loop;

  if spezi_set is not null then
    insert into games.sets (match, set_number, team_a_score, team_b_score, type, set_awarded)
    values (v_match_id, v_set_count, (spezi_set ->> 'team_a_score')::numeric, (spezi_set ->> 'team_b_score')::numeric,
            'spezi', (spezi_set ->> 'set_awarded')::boolean);
  end if;

  return v_match_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Sliding women gap
-- ---------------------------------------------------------------------------------------------
-- elo_config.women_gap is the gap at a women index of 1350, 40 more or less per 100 points, never
-- below 0. Measured on 73 women with both indexes: about 80 below 1150, about 470 above 1550.
create or replace function games.start_index(p_gender text, p_rg_index numeric, p_start_level text, p_start_hub_index numeric default null)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case
    when games.start_source(p_rg_index, p_start_hub_index) = 'manual' then p_start_hub_index
    when p_gender = 'w' then b.value - greatest(0, c.women_gap + 0.4 * (b.value - 1350))
    else b.value
  end
  from games.elo_config c,
       (select case when p_rg_index > 0 then p_rg_index else games.division_value(p_start_level) end as value) b
  where c.id = 1;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Match rating and start index with the last RG index
-- ---------------------------------------------------------------------------------------------
create or replace function games.apply_elo_for_match(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m games.match;
  cfg games.elo_config;
  v_sets_a int;
  v_total int;
  v_share_a numeric;
  v_team_a numeric;
  v_team_b numeric;
  v_expected_a numeric;
  hist record;
  pl record;
begin
  perform games.lock_ratings();

  select * into m from games.match where id = p_match;

  -- Sets of an older match changed (edit or delete): later matches were rated on the old result,
  -- so replay everything. The usual case, a correction of the latest match, stays a quick undo.
  if m.id is not null and exists (
    select 1 from games.elo_history h join games.match lm on lm.id = h.match
     where h.kind = 'match' and (lm.created_at, lm.id) > (m.created_at, m.id)
  ) then
    perform games.recompute_all_elo_from_scratch();
    return;
  end if;

  -- Undo an earlier calculation of this match (sets edited or deleted, match deleted).
  for hist in select * from games.elo_history where match = p_match loop
    update games.hub_index set hub_index = hub_index - hist.delta where player = hist."user";
    update games.players set matches_played = greatest(coalesce(matches_played, 0) - 1, 0) where player = hist."user";
  end loop;
  delete from games.elo_history where match = p_match;

  if m.id is null or not coalesce(m.rated, true) then
    return;
  end if;

  select count(*) filter (where team_a_score > team_b_score), count(*)
    into v_sets_a, v_total
    from games.sets
   where match = p_match and type = 'normal';
  if v_total = 0 then
    return;
  end if;

  select * into cfg from games.elo_config where id = 1;

  -- Set share: 2:0 = 1, 2:1 = 0.67, 1:1 = 0.5. Points inside sets don't count.
  v_share_a := v_sets_a::numeric / v_total;

  select avg(s.hub_index) into v_team_a from games.hub_index s where s.player in (m.a_player_1, m.a_player_2);
  select avg(s.hub_index) into v_team_b from games.hub_index s where s.player in (m.b_player_1, m.b_player_2);
  -- RG's own scale: 550 on the sum of a team's two indexes, 275 on their average.
  v_expected_a := 1.0 / (1.0 + power(10.0, (v_team_b - v_team_a) / 275.0));

  for pl in
    select p.player,
           coalesce(p.matches_played, 0) as played,
           s.hub_index,
           -- Newcomers move fast, unless an RG index already says how strong they are.
           case when coalesce(p.matches_played, 0) < cfg.new_player_matches
                 and games.start_source(games.known_rg_index(p.rg_index, p.last_rg_index), p.start_hub_index) <> 'rg'
                then cfg.k_new else cfg.k_established end as k,
           case when p.player in (m.a_player_1, m.a_player_2)
                then v_share_a - v_expected_a
                else (1 - v_share_a) - (1 - v_expected_a) end as surprise
      from games.players p
      join games.hub_index s on s.player = p.player
     where p.player in (m.a_player_1, m.a_player_2, m.b_player_1, m.b_player_2)
  loop
    -- Each player moves with their own K: newcomers fast, established partners unaffected by that.
    insert into games.elo_history (match, "user", old_rating, new_rating, delta, kind)
    values (
      p_match, pl.player, pl.hub_index,
      pl.hub_index + pl.k * pl.surprise,
      pl.k * pl.surprise,
      'match'
    );
    update games.hub_index
       set hub_index = hub_index + pl.k * pl.surprise
     where player = pl.player;
    update games.players set matches_played = pl.played + 1 where player = pl.player;
  end loop;
end;
$$;

create or replace function games.recompute_all_elo_from_scratch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec record;
begin
  perform games.lock_ratings();

  insert into games.hub_index (player, hub_index)
  select p.player, games.start_index(p.gender, games.known_rg_index(p.rg_index, p.last_rg_index), p.start_level, p.start_hub_index)
    from games.players p
  on conflict (player) do update set hub_index = excluded.hub_index;
  update games.players set matches_played = 0 where coalesce(matches_played, 0) <> 0;
  delete from games.elo_history where true;

  for rec in select id from games.match order by created_at, id loop
    perform games.apply_elo_for_match(rec.id);
  end loop;
end;
$$;

create or replace function games.trg_hub_index_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into games.hub_index (player, hub_index)
  values (new.player, games.start_index(new.gender, games.known_rg_index(new.rg_index, new.last_rg_index), new.start_level, new.start_hub_index))
  on conflict (player) do nothing;
  return null;
end;
$$;

create or replace function games.trg_hub_index_start_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old numeric := games.start_index(old.gender, games.known_rg_index(old.rg_index, old.last_rg_index), old.start_level, old.start_hub_index);
  v_new numeric := games.start_index(new.gender, games.known_rg_index(new.rg_index, new.last_rg_index), new.start_level, new.start_hub_index);
  v_old_source text := games.start_source(games.known_rg_index(old.rg_index, old.last_rg_index), old.start_hub_index);
  v_new_source text := games.start_source(games.known_rg_index(new.rg_index, new.last_rg_index), new.start_hub_index);
begin
  if v_old = v_new and v_old_source = v_new_source then
    return null;
  end if;

  perform games.lock_ratings();

  if coalesce(new.matches_played, 0) = 0 then
    update games.hub_index set hub_index = v_new where player = new.player;
  elsif v_old_source = v_new_source
        and v_new_source = 'rg'
        and old.gender is not distinct from new.gender then
    -- RG shift: official results count, app results are kept.
    update games.hub_index set hub_index = hub_index + (v_new - v_old) where player = new.player;
    insert into games.elo_history (match, "user", old_rating, new_rating, delta, kind)
    select null, new.player, s.hub_index - (v_new - v_old), s.hub_index, v_new - v_old, 'rg_update'
      from games.hub_index s where s.player = new.player;
  else
    -- New start source (first RG link, RG ID removed, start level, typed start or gender change):
    -- replay everything, because this player's old results also moved their opponents.
    perform games.recompute_all_elo_from_scratch();
  end if;
  return null;
end;
$$;

drop trigger trg_hub_index_start_change on games.players;
create trigger trg_hub_index_start_change
  after update of rg_index, last_rg_index, start_level, start_hub_index, gender on games.players
  for each row execute function games.trg_hub_index_start_change();

-- The daily refresh updates many players at the same time and several of them may replay. Take the rating
-- lock before the row lock (statement trigger), or a replay waits for a row whose update waits for the replay.
create or replace function games.trg_players_lock_ratings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform games.lock_ratings();
  return null;
end;
$$;
revoke execute on function games.trg_players_lock_ratings() from public, anon, authenticated;
create trigger trg_players_lock_ratings
  before update of rg_index, last_rg_index, start_level, start_hub_index, gender on games.players
  for each statement execute function games.trg_players_lock_ratings();
