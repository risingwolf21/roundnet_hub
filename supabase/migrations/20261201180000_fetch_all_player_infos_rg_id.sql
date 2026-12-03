-- The daily cron (games.fetch_all_player_infos_from_pz) still sent rg_link, but since
-- 20261121120000_playerzone_rg_id_only the fetch-player-info edge function needs rg_id
-- and answered 400 for every player. RG index, gender and Pro status were no longer
-- refreshed, so they drifted away from the (fresh) Bundesliga roster data.
-- Send rg_id, and only for players that have one.
create or replace function games.fetch_all_player_infos_from_pz()
returns void
language plpgsql
set search_path = 'games', 'pg_temp'
as $$
declare
  player_record record;
begin
  for player_record in
    select player, rg_id from games.players where rg_id is not null
  loop
    perform public.invoke_edge_function(
      'fetch-player-info',
      jsonb_build_object('rg_id', player_record.rg_id, 'player', player_record.player),
      5000
    );
  end loop;
end;
$$;
