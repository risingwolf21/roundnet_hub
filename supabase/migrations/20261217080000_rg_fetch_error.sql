-- Why the last Playerzone lookup for a player failed, so the profile page can tell the user
-- to correct their RG ID. Written by the fetch-player-info edge function (null on success),
-- cleared when the user changes their RG ID.
alter table games.players
  add column rg_fetch_error text
  check (rg_fetch_error in ('invalid_rg_id', 'not_found', 'fetch_failed', 'unreadable'));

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
      new.rg_avatar_url := null;
      new.rg_fetch_error := null;
    end if;
  end if;
  return new;
end;
$$;

-- Same view as before, plus rg_fetch_error and linked_user_id at the end. Users created since
-- 20260429053301 have their own player id and are found by linked_user_id: the profile page read
-- them by player = user id and showed no stored RG ID, and their hidden index was hidden from themselves.
create or replace view games.players_public with (security_invoker = on) as
SELECT player,
    gender,
    rg_id,
    rg_link,
    rg_avatar_url,
    pro_status,
        CASE
            WHEN (hide_rating AND (auth.uid() <> coalesce(linked_user_id, player))) THEN NULL::numeric
            ELSE ka_index
        END AS ka_index,
        CASE
            WHEN (hide_rating AND (auth.uid() <> coalesce(linked_user_id, player))) THEN NULL::numeric
            ELSE rg_index
        END AS rg_index,
        CASE
            WHEN (hide_rating AND (auth.uid() <> coalesce(linked_user_id, player))) THEN NULL::numeric
            ELSE effective_rating_cached
        END AS effective_rating_cached,
    hide_rating,
    rg_fetch_error,
    linked_user_id
   FROM games.players p;
