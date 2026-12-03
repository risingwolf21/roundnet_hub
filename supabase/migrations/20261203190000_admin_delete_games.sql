-- Admins delete games created by mistake, also games they did not play in.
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
