-- Admins delete games created by mistake and enter or correct scores, also in games they did not play in.
-- The row-level policies on games.match/games.sets already allow everything for 'games.admin'
-- (see, edit and delete every game), but the right itself was never registered, so nobody could hold it.
INSERT INTO public.permissions(name, description)
VALUES ('games.admin', 'Alle Spiele sehen, korrigieren und löschen (auch fremde)')
ON CONFLICT (name) DO NOTHING;

-- Deleting a played match did not take back its rating changes: the cascade removed the elo history
-- before the set trigger could read it. Removing the sets first lets games.trg_recalc_sets_elo revert them.
-- Security definer: the caller may delete the match (policy checked) but not see all of its sets.
create or replace function games.trg_match_delete_sets_first()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  delete from games.sets where match = old.id;
  return old;
end;
$$;

revoke execute on function games.trg_match_delete_sets_first() from public, anon, authenticated;

create trigger trg_match_delete_sets_first
  before delete on games.match
  for each row execute function games.trg_match_delete_sets_first();

-- games.admin also sees the sets and rating changes of private games they did not play in, so they can
-- open such a game and enter or correct its scores (insert/update/delete on sets already allow games.admin).
drop policy if exists sets_select_public_or_member on games.sets;
create policy sets_select_public_or_member on games.sets for select to authenticated using (
  (select games.is_match_public_or_match_member(match)) or (select public.authorize('games.admin'))
);

drop policy if exists el_history_if_participant on games.elo_history;
create policy el_history_if_participant on games.elo_history for select to authenticated using (
  (select games.is_match_public_or_match_member(match)) or (select public.authorize('games.admin'))
);

drop policy if exists elo_calc_log_select_if_participant on games.elo_calc_log;
create policy elo_calc_log_select_if_participant on games.elo_calc_log for select to authenticated using (
  (select games.is_match_public_or_match_member(match)) or (select public.authorize('games.admin'))
);
