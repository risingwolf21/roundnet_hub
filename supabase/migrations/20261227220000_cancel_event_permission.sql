-- The app offers cancelling an event to everyone with event.cancel, but the update policy on events only
-- accepts event.edit, so trainers with the cancel right alone got an error (Sentry ROUNDNET-KARLSRUHE-217).
-- A policy can't be limited to one column, so this function changes isCancelled and nothing else.
create or replace function public.set_event_cancelled(p_event uuid, p_cancelled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.events
  set "isCancelled" = p_cancelled
  where id = p_event
    and public.authorize('event.cancel')
    and public.is_full_member_of_group("group")
    and not public.is_guest();

  if not found then
    raise exception 'not allowed to cancel this event' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.set_event_cancelled(uuid, boolean) from public, anon;
grant execute on function public.set_event_cancelled(uuid, boolean) to authenticated, service_role;
