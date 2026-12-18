-- Opening an event link without access (no group with feature `events`, or not in the event's
-- group): RLS hides the event, so the app could only show "not loaded". event_access_info() gives
-- the few fields the "join this group" page needs for one event id: event title and time, and the
-- group with how to join it. Place, attendees and chat stay members-only. Event ids are random
-- UUIDs, so only people who got the link learn this. Guests (anonymous trial users) get nothing.
create or replace function public.event_access_info(p_event uuid)
returns table (
  event_title text,
  starting_date_time timestamptz,
  end_date_time timestamptz,
  group_id uuid,
  group_name text,
  -- The user can find the group in the group list (same rule as the event_group select policy).
  findable boolean,
  -- Joining without a request is allowed (same rule as the group_user_mapping insert policy).
  can_join_directly boolean,
  -- The user's current role in the group (e.g. 'joinRequested'), null when not in it.
  my_role public."GroupRole"
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.title,
    e."startingDateTime",
    e."endDateTime",
    g.id,
    g.name,
    (g.parent_group is null and g.visible)
      or (g.is_public and g.parent_group is not null and public.is_full_member_of_group(g.parent_group)),
    public.is_group_public_joinable(g.id),
    (select m.role from public.group_user_mapping m where m."group" = g.id and m."user" = auth.uid())
  from public.events e
  join public.event_group g on g.id = e."group"
  where e.id = p_event
    and auth.uid() is not null
    and not public.is_guest();
$$;

revoke execute on function public.event_access_info(uuid) from public, anon;
grant execute on function public.event_access_info(uuid) to authenticated, service_role;
