-- Matches saved from the standalone constellations page (/constellations) can be deleted by whoever saved
-- them, as long as no scores were entered yet (a mistake right after saving). Their sets cascade.
-- Played matches keep the existing rule (participants with games.delete.own, or games.admin).

-- Reads sets regardless of the caller's own row-level access to them.
create or replace function games.match_has_sets(p_match uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$ select exists (select 1 from games.sets s where s.match = p_match) $$;

revoke execute on function games.match_has_sets(uuid) from public, anon;
grant execute on function games.match_has_sets(uuid) to authenticated;

create policy "match_delete_own_unscored_constellations"
  on "games"."match"
  as permissive
  for delete
  to authenticated
using (
  created_by::text = (select auth.uid())::text
  and (select public.authorize('constellations.use'))
  and not games.match_has_sets(id)
);
