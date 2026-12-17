-- Index rework (docs/plans/index-rework, ADR 0002): one hidden Hub index per player on the open RG
-- scale, plain Elo on the set share, per-player K, no gender handicap. Players only see their rank
-- (and later their tier) within their ranking category (Open / Women) and a form arrow.
--
-- Replaces: games.players.ka_index + effective_rating_cached, games.elo_calc_log, the blend /
-- confidence / category-offset functions and the leaderboard view.
-- The one-time replay of all rated matches is NOT part of this migration: run
-- `select games.recompute_all_elo_from_scratch();` per tenant after the release (Karl's go).

-- ---------------------------------------------------------------------------------------------
-- 1. Old objects that read the columns going away
-- ---------------------------------------------------------------------------------------------
drop view if exists games.leaderboard;
drop view if exists games.user_matches;
drop view if exists games.unified_player_profiles;
drop view if exists games.players_public;

drop function if exists games.calculate_match_physics(numeric, numeric, numeric, numeric, integer, integer, integer, integer, numeric, uuid, uuid, uuid, uuid);
drop function if exists games.calculate_effective_rating(numeric, numeric, integer);
drop function if exists games.determine_k_factor(integer, numeric);
drop function if exists games.get_confidence_level(integer);
drop function if exists games.category_offset(text);
drop type if exists games.elo_calculation_result;
drop table if exists games.elo_calc_log;

-- ---------------------------------------------------------------------------------------------
-- 2. Config (one row, shared formula for both tenants)
-- ---------------------------------------------------------------------------------------------
alter table games.elo_config
  drop column w_rg,
  drop column w_ka,
  drop column rg_offset,
  drop column rg_scale,
  drop column k_factor,
  drop column men_offset,
  drop column mixed_offset,
  drop column women_offset,
  drop column upset_bonus_per_level,
  add column k_new integer not null default 40,
  add column k_established integer not null default 20,
  add column new_player_matches integer not null default 10,
  -- women RG index minus open RG index, measured 2026-12-17 on the 7 member women who have both (mean 246)
  add column women_gap numeric not null default 250;

insert into games.elo_config (id) values (1) on conflict (id) do nothing;

-- Only admins change the formula (it was writable by every member before).
revoke insert, update, delete on games.elo_config from authenticated;
grant update (women_gap) on games.elo_config to authenticated;
-- The table only had the restrictive guests_blocked policy, so nobody could read or change it through the API.
create policy elo_config_read on games.elo_config for select to authenticated using (true);
create policy elo_config_update_admin on games.elo_config for update to authenticated
  using ((select public.authorize('games.admin'))) with check ((select public.authorize('games.admin')));

-- ---------------------------------------------------------------------------------------------
-- 3. Players: start level, ranking category, open RG index; the hidden number lives elsewhere
-- ---------------------------------------------------------------------------------------------
alter table games.players
  drop column ka_index,
  drop column effective_rating_cached,
  -- Women's open RG index (the profile badge, rg_index, is their women index). Null for men.
  add column rg_open_index numeric,
  add column start_level text check (start_level in ('basic', 'intermediate', 'advanced', 'contender')),
  -- null = preselected from gender (see games.ranking_category_of)
  add column ranking_category text check (ranking_category in ('open', 'women'));

-- Not readable by players (no grants, RLS on without policies): only security definer functions.
create table games.player_strength (
  player uuid primary key references games.players (player) on update cascade on delete cascade,
  hub_index numeric not null
);
alter table games.player_strength enable row level security;
revoke all on games.player_strength from anon, authenticated;
create policy guests_blocked on games.player_strength as restrictive to authenticated
  using (not (select public.is_guest())) with check (not (select public.is_guest()));

-- History: the point values stay internal, players only get the direction.
alter table games.elo_history
  drop column eff_new_rating,
  drop column eff_old_rating,
  alter column match drop not null,
  add column kind text not null default 'match' check (kind in ('match', 'rg_update')),
  add column direction smallint generated always as (sign(delta)::smallint) stored;
revoke select on games.elo_history from anon, authenticated;
grant select (id, created_at, match, "user", kind, direction) on games.elo_history to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Start index
-- ---------------------------------------------------------------------------------------------
create or replace function games.division_value(p_level text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  -- Roundnet Germany's RGX start values per division; no division = 1200.
  select case p_level
    when 'basic' then 1000
    when 'intermediate' then 1100
    when 'advanced' then 1250
    when 'contender' then 1400
    else 1200
  end::numeric;
$$;

-- Open RG index; a woman without one: women RG index - women gap; without RG: division value
-- (minus the women gap for women).
create or replace function games.start_index(p_gender text, p_rg_index numeric, p_rg_open_index numeric, p_start_level text)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case
    when p_rg_open_index > 0 then p_rg_open_index
    when p_rg_index > 0 then p_rg_index - case when p_gender = 'w' then c.women_gap else 0 end
    else games.division_value(p_start_level) - case when p_gender = 'w' then c.women_gap else 0 end
  end
  from games.elo_config c where c.id = 1;
$$;

-- Where the start index comes from; a new source means a full replay, a changed value of the same
-- RG source means an RG shift.
create or replace function games.start_source(p_rg_index numeric, p_rg_open_index numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_rg_open_index > 0 then 'open' when p_rg_index > 0 then 'rg' else 'level' end;
$$;

create or replace function games.ranking_category_of(p_category text, p_gender text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_category, case when p_gender = 'w' then 'women' else 'open' end);
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Match rating
-- ---------------------------------------------------------------------------------------------
-- All rating writes run one after another (match reports, replays, RG shifts).
create or replace function games.lock_ratings()
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('games.ratings'));
$$;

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

  -- Undo an earlier calculation of this match (sets edited or deleted, match deleted).
  for hist in select * from games.elo_history where match = p_match loop
    update games.player_strength set hub_index = hub_index - hist.delta where player = hist."user";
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

  select avg(s.hub_index) into v_team_a from games.player_strength s where s.player in (m.a_player_1, m.a_player_2);
  select avg(s.hub_index) into v_team_b from games.player_strength s where s.player in (m.b_player_1, m.b_player_2);
  v_expected_a := 1.0 / (1.0 + power(10.0, (v_team_b - v_team_a) / 400.0));

  for pl in
    select p.player,
           coalesce(p.matches_played, 0) as played,
           s.hub_index,
           case when p.player in (m.a_player_1, m.a_player_2)
                then v_share_a - v_expected_a
                else (1 - v_share_a) - (1 - v_expected_a) end as surprise
      from games.players p
      join games.player_strength s on s.player = p.player
     where p.player in (m.a_player_1, m.a_player_2, m.b_player_1, m.b_player_2)
  loop
    -- Each player moves with their own K: newcomers fast, established partners unaffected by that.
    insert into games.elo_history (match, "user", old_rating, new_rating, delta, kind)
    values (
      p_match, pl.player, pl.hub_index,
      pl.hub_index + (case when pl.played < cfg.new_player_matches then cfg.k_new else cfg.k_established end) * pl.surprise,
      (case when pl.played < cfg.new_player_matches then cfg.k_new else cfg.k_established end) * pl.surprise,
      'match'
    );
    update games.player_strength
       set hub_index = hub_index + (case when pl.played < cfg.new_player_matches then cfg.k_new else cfg.k_established end) * pl.surprise
     where player = pl.player;
    update games.players set matches_played = pl.played + 1 where player = pl.player;
  end loop;
end;
$$;
revoke execute on function games.apply_elo_for_match(uuid) from public, anon, authenticated;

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

  insert into games.player_strength (player, hub_index)
  select p.player, games.start_index(p.gender, p.rg_index, p.rg_open_index, p.start_level)
    from games.players p
  on conflict (player) do update set hub_index = excluded.hub_index;
  update games.players set matches_played = 0 where coalesce(matches_played, 0) <> 0;
  delete from games.elo_history where true;

  for rec in select id from games.match order by created_at, id loop
    perform games.apply_elo_for_match(rec.id);
  end loop;
end;
$$;
revoke execute on function games.recompute_all_elo_from_scratch() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Keeping the Hub index in step with RG data and start levels
-- ---------------------------------------------------------------------------------------------
create or replace function games.trg_player_strength_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into games.player_strength (player, hub_index)
  values (new.player, games.start_index(new.gender, new.rg_index, new.rg_open_index, new.start_level))
  on conflict (player) do nothing;
  return null;
end;
$$;

create trigger trg_player_strength_insert
  after insert on games.players
  for each row execute function games.trg_player_strength_insert();

create or replace function games.trg_player_strength_start_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old numeric := games.start_index(old.gender, old.rg_index, old.rg_open_index, old.start_level);
  v_new numeric := games.start_index(new.gender, new.rg_index, new.rg_open_index, new.start_level);
begin
  if v_old = v_new then
    return null;
  end if;

  perform games.lock_ratings();

  if coalesce(new.matches_played, 0) = 0 then
    update games.player_strength set hub_index = v_new where player = new.player;
  elsif games.start_source(old.rg_index, old.rg_open_index) = games.start_source(new.rg_index, new.rg_open_index)
        and games.start_source(new.rg_index, new.rg_open_index) <> 'level'
        and old.gender is not distinct from new.gender then
    -- RG shift: official results count, app results are kept.
    update games.player_strength set hub_index = hub_index + (v_new - v_old) where player = new.player;
    insert into games.elo_history (match, "user", old_rating, new_rating, delta, kind)
    select null, new.player, s.hub_index - (v_new - v_old), s.hub_index, v_new - v_old, 'rg_update'
      from games.player_strength s where s.player = new.player;
  else
    -- New start source (first RG link, first open index, start level or gender change):
    -- replay everything, because this player's old results also moved their opponents.
    perform games.recompute_all_elo_from_scratch();
  end if;
  return null;
end;
$$;

create trigger trg_player_strength_start_change
  after update of rg_index, rg_open_index, start_level, gender on games.players
  for each row execute function games.trg_player_strength_start_change();

-- Players may also pick their start level and ranking category (besides gender, rg_id, hide_rating).
grant update (start_level, ranking_category) on games.players to authenticated;

-- A new RG ID also clears the open RG index until Playerzone is read again.
create or replace function games.trg_players_reset_rg_data()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.rg_id := nullif(upper(btrim(new.rg_id)), '');
    if new.rg_id is distinct from old.rg_id then
      if new.rg_id is not null and new.rg_id !~ '^[A-Z]{3}[0-9]+$' then
        raise exception 'Invalid RG ID: %', new.rg_id using errcode = '22023';
      end if;
      new.rg_index := null;
      new.rg_open_index := null;
      new.rg_avatar_url := null;
      new.rg_fetch_error := null;
    end if;
  end if;
  return new;
end;
$$;

insert into games.player_strength (player, hub_index)
select p.player, games.start_index(p.gender, p.rg_index, p.rg_open_index, p.start_level)
  from games.players p
on conflict (player) do nothing;

-- ---------------------------------------------------------------------------------------------
-- 7. Match creation: new guests get a start level, never a number
-- ---------------------------------------------------------------------------------------------
drop function if exists games.add_match_with_sets(uuid, numeric, uuid, numeric, uuid, numeric, uuid, numeric, json, uuid, uuid, boolean, json, boolean, json, json);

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
  player_genders json default '{}'::json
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
begin
  if not (coalesce((select public.authorize('event.create.constellations')), false)
          or coalesce((select public.authorize('constellations.use')), false)) then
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
      insert into games.players (player, display_name, gender, start_level, matches_played)
      values (v_guest.id, nullif(player_names ->> v_guest.id::text, ''),
              coalesce(nullif(player_genders ->> v_guest.id::text, ''), 'm'),
              case when v_guest.level in ('basic', 'intermediate', 'advanced', 'contender') then v_guest.level end, 0);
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
revoke execute on function games.add_match_with_sets(uuid, text, uuid, text, uuid, text, uuid, text, json, uuid, uuid, boolean, json, boolean, json, json) from public, anon;
grant execute on function games.add_match_with_sets(uuid, text, uuid, text, uuid, text, uuid, text, json, uuid, uuid, boolean, json, boolean, json, json) to authenticated, service_role;

-- Constellations: start index per RG division for guests and attendees without player data,
-- replacing the RG-index percentiles of 20261217140000 (one set of levels everywhere).
drop function if exists games.start_level_indexes();
create or replace function games.start_levels()
returns table (level text, open_index integer, women_index integer)
language sql
stable
set search_path = ''
as $$
  select l.level,
         round(games.start_index('m', null, null, l.level))::integer,
         round(games.start_index('w', null, null, l.level))::integer
    from unnest(array['basic', 'intermediate', 'advanced', 'contender']) with ordinality as l(level, ord)
   order by l.ord;
$$;
revoke execute on function games.start_levels() from public, anon;
grant execute on function games.start_levels() to authenticated, service_role;

-- Guest merge created the target row with the old rating columns.
create or replace function games.merge_guest_player(target_user_id uuid, guest_player_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_display_name text;
    v_target_player_id uuid;
begin
    if not public.authorize('games.admin.merge_accounts') then
        raise exception 'Dir fehlt die Berechtigung, Accounts zu mergen!';
    end if;

    select player into v_target_player_id from games.players where linked_user_id = target_user_id;

    if v_target_player_id is null then
        select "displayName" into v_display_name from public.user where id = target_user_id;
        insert into games.players (linked_user_id, display_name, matches_played)
        values (target_user_id, v_display_name, 0)
        returning player into v_target_player_id;
    end if;

    if v_target_player_id = guest_player_id then
        raise exception 'Diese Accounts sind bereits gemerged oder identisch!';
    end if;

    if exists (
        select 1 from games.match
        where (a_player_1 = v_target_player_id and a_player_2 = guest_player_id)
           or (a_player_1 = guest_player_id and a_player_2 = v_target_player_id)
           or (b_player_1 = v_target_player_id and b_player_2 = guest_player_id)
           or (b_player_1 = guest_player_id and b_player_2 = v_target_player_id)
    ) then
        raise exception 'Merge abgebrochen: Der Gast-Account und der echte Account wurden bereits im selben Team eingesetzt. Bitte korrigiere erst das betroffene Match.';
    end if;

    if exists (
        select 1 from games.match
        where ((a_player_1 = v_target_player_id or a_player_2 = v_target_player_id) and (b_player_1 = guest_player_id or b_player_2 = guest_player_id))
           or ((a_player_1 = guest_player_id or a_player_2 = guest_player_id) and (b_player_1 = v_target_player_id or b_player_2 = v_target_player_id))
    ) then
        raise exception 'Merge abgebrochen: Die Accounts haben in der Vergangenheit gegeneinander gespielt.';
    end if;

    update games.match set a_player_1 = v_target_player_id where a_player_1 = guest_player_id;
    update games.match set a_player_2 = v_target_player_id where a_player_2 = guest_player_id;
    update games.match set b_player_1 = v_target_player_id where b_player_1 = guest_player_id;
    update games.match set b_player_2 = v_target_player_id where b_player_2 = guest_player_id;
    update games.elo_history set "user" = v_target_player_id where "user" = guest_player_id;

    delete from games.players where player = guest_player_id;

    -- The guest's games now count from the real player's start index.
    perform games.recompute_all_elo_from_scratch();
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 8. What players and trainers can read
-- ---------------------------------------------------------------------------------------------
-- Ranking per category: rank and (from 10 ranked players on) tier, form arrow over 30 days.
-- Ranked = at least 5 rated matches, one of them in the last 180 days. Players who hide their
-- rating are left out for everyone but themselves.
create or replace function games.ranking()
returns table (
  player_id uuid,
  linked_user_id uuid,
  name text,
  avatar_url text,
  category text,
  matches_played integer,
  ranked boolean,
  "position" integer,
  ranked_count integer,
  tier smallint,
  form smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select p.player,
           p.linked_user_id,
           coalesce(u."displayName", p.display_name, 'Unbekannter Spieler') as name,
           coalesce(u."avatarUrl", p.rg_avatar_url, '') as avatar_url,
           games.ranking_category_of(p.ranking_category, p.gender) as category,
           coalesce(p.matches_played, 0) as matches_played,
           p.hide_rating,
           s.hub_index,
           coalesce(p.matches_played, 0) >= 5 and exists (
             select 1 from games.elo_history h join games.match m on m.id = h.match
              where h."user" = p.player and h.kind = 'match' and m.created_at >= now() - interval '180 days'
           ) as ranked,
           (select sign(sum(h.delta))::smallint from games.elo_history h
             where h."user" = p.player and h.created_at >= now() - interval '30 days') as form
      from games.players p
      join games.player_strength s on s.player = p.player
      left join public."user" u on u.id = p.linked_user_id
     where coalesce(p.matches_played, 0) > 0
  ),
  ranked as (
    select b.player,
           rank() over w as pos,
           count(*) over (partition by b.category) as cnt,
           ntile(5) over (partition by b.category order by b.hub_index) as tile
      from base b
     where b.ranked
    window w as (partition by b.category order by b.hub_index desc)
  )
  select b.player, b.linked_user_id, b.name, b.avatar_url, b.category, b.matches_played, b.ranked,
         r.pos::integer, coalesce(r.cnt, 0)::integer,
         case when r.cnt >= 10 then r.tile::smallint end,
         coalesce(b.form, 0::smallint)
    from base b
    left join ranked r on r.player = b.player
   where not b.hide_rating
      or (select auth.uid()) = coalesce(b.linked_user_id, b.player)
   order by b.category, r.pos nulls last, b.name;
$$;
revoke execute on function games.ranking() from public, anon;
grant execute on function games.ranking() to authenticated;

-- The hidden number, only for people who build constellations.
create or replace function games.player_strengths(p_players uuid[])
returns table (player uuid, hub_index numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (coalesce(public.authorize('event.create.constellations'), false)
          or coalesce(public.authorize('constellations.use'), false)
          or coalesce(public.authorize('games.admin'), false)) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  return query select s.player, round(s.hub_index) from games.player_strength s where s.player = any (p_players);
end;
$$;
revoke execute on function games.player_strengths(uuid[]) from public, anon;
grant execute on function games.player_strengths(uuid[]) to authenticated;

-- Admins correct a player's start level.
create or replace function games.admin_set_start_level(p_player uuid, p_level text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.authorize('games.admin'), false) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  update games.players set start_level = p_level where player = p_player;
end;
$$;
revoke execute on function games.admin_set_start_level(uuid, text) from public, anon;
grant execute on function games.admin_set_start_level(uuid, text) to authenticated;

-- Same view as before without the rating columns.
create view games.players_public with (security_invoker = on) as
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
       start_level,
       games.ranking_category_of(ranking_category, gender) as ranking_category
  from games.players p;
grant select on games.players_public to authenticated;

create view games.unified_player_profiles with (security_invoker = on) as
select p.player as player_id,
       p.gender,
       p.pro_status,
       coalesce(u."displayName", p.display_name, 'Unbekannter Spieler') as full_name,
       p.linked_user_id
  from games.players p
  left join public."user" u on p.linked_user_id = u.id;
grant select on games.unified_player_profiles to authenticated;

-- Match list: the point changes become one direction per team.
create view games.user_matches with (security_invoker = on) as
with match_stats as (
  select s.match,
         count(*) filter (where s.team_a_score > s.team_b_score) as sets_won_a,
         count(*) filter (where s.team_b_score > s.team_a_score) as sets_won_b,
         string_agg((s.team_a_score || ':' || s.team_b_score), ', ' order by s.created_at) as scores_list
    from games.sets s
   where s.type = 'normal'
   group by s.match
), player_names as (
  select m_1.id as mid,
         games.get_player_short_name(m_1.a_player_1) as n_a1,
         games.get_player_short_name(m_1.a_player_2) as n_a2,
         games.get_player_short_name(m_1.b_player_1) as n_b1,
         games.get_player_short_name(m_1.b_player_2) as n_b2
    from games.match m_1
)
select m.id as match_id,
       m.created_at,
       m.event,
       m.rated,
       m.is_public,
       concat_ws(' / ', nullif(pn.n_a1, ''), nullif(pn.n_a2, '')) as team_a_name,
       concat_ws(' / ', nullif(pn.n_b1, ''), nullif(pn.n_b2, '')) as team_b_name,
       m.a_player_1 as team_a_p1,
       m.a_player_2 as team_a_p2,
       m.b_player_1 as team_b_p1,
       m.b_player_2 as team_b_p2,
       coalesce(ms.scores_list, '') as set_scores,
       coalesce(ms.sets_won_a, 0) as sets_won_a,
       coalesce(ms.sets_won_b, 0) as sets_won_b,
       (select h.direction from games.elo_history h where h.match = m.id and h."user" = m.a_player_1) as direction_a,
       (select h.direction from games.elo_history h where h.match = m.id and h."user" = m.b_player_1) as direction_b,
       case
         when ms.sets_won_a > ms.sets_won_b then 'team_a'
         when ms.sets_won_b > ms.sets_won_a then 'team_b'
         when ms.sets_won_a = ms.sets_won_b and ms.match is not null then 'draw'
         else 'undetermined'
       end as winner_side
  from games.match m
  join player_names pn on pn.mid = m.id
  left join match_stats ms on ms.match = m.id;
grant select on games.user_matches to authenticated;

-- Trigger functions are not callable through the API.
revoke execute on function games.trg_player_strength_insert() from public, anon, authenticated;
revoke execute on function games.trg_player_strength_start_change() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Sign-up: the optional start level arrives as auth metadata, like the RG ID (20261208090000).
-- An unknown value is ignored, so it never blocks the sign-up.
-- ---------------------------------------------------------------------------------------------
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
  if v_level in ('basic', 'intermediate', 'advanced', 'contender') then
    update games.players set start_level = v_level where linked_user_id = new.id;
  end if;

  return new;
end;$function$;

-- A new women gap moves the start index of every woman without an open index: replay everything.
create or replace function games.trg_elo_config_replay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.women_gap is distinct from old.women_gap then
    perform games.recompute_all_elo_from_scratch();
  end if;
  return new;
end;
$$;
revoke execute on function games.trg_elo_config_replay() from public, anon, authenticated;
create trigger trg_elo_config_replay after update of women_gap on games.elo_config
  for each row execute function games.trg_elo_config_replay();
