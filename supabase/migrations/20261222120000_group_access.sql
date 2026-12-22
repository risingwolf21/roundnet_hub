-- One setting for who sees and joins a group, instead of visible + is_public + need_request_to_join:
--   open    = whoever sees the group joins directly
--   request = whoever sees the group can ask to join, a group admin accepts
--   hidden  = only members see the group, group admins add people
-- A main group that is not hidden is seen by everyone, a subgroup by the full members of its parent group.
-- New: a join request needs a group with access 'request' (any group id was accepted before).
create type public.group_access as enum ('open', 'request', 'hidden');

alter table public.event_group add column access public.group_access not null default 'request';

-- Same behaviour as before for every existing group. The triggers only log and notify, which this must not do.
alter table public.event_group disable trigger user;
update public.event_group set access = (case
    when not visible or (parent_group is not null and not is_public) then 'hidden'
    when is_public and not need_request_to_join then 'open'
    else 'request'
  end)::public.group_access;
alter table public.event_group enable trigger user;

drop policy groups_select on public.event_group;
create policy groups_select on public.event_group for select to authenticated using (
  (access <> 'hidden' and (parent_group is null or parent_group in (select public.my_full_member_group_ids())))
  or id in (select public.my_member_group_ids())
  or (select public.authorize('supabase.admin'::text))
  or (select public.authorize('groups.manage.admin'::text))
);

-- The lookup in event_group runs with the user's own rights, so nobody joins a group they can't see.
drop policy gum_insert on public.group_user_mapping;
create policy gum_insert on public.group_user_mapping for insert to authenticated with check (
  ("user" = (select auth.uid()) and exists (
    select 1 from public.event_group g
    where g.id = group_user_mapping."group"
      and ((g.access = 'open' and group_user_mapping.role = 'user'::public."GroupRole")
        or (g.access = 'request' and group_user_mapping.role = 'joinRequested'::public."GroupRole"))
  ))
  or ((role = 'user'::public."GroupRole") and public.is_user_admin_in_group("group"))
  or ((role = 'admin'::public."GroupRole")
      and (public.is_user_admin_in_group("group") or public.authorize('supabase.admin'::text)
           or (public.authorize('groups.manage.admin'::text) and public.group_has_no_members("group"))))
);
drop function public.is_group_public_joinable(uuid);

create or replace function public.is_parent_member_of_group(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.event_group g
    join public.group_user_mapping gum on gum."group" = g.parent_group
    where g.id = p_group
      and g.access <> 'hidden'
      and gum."user" = (select auth.uid())
      and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole")
  );
$$;

create or replace function public.my_event_group_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select g from public.my_member_group_ids() g
  union
  select sub.id
  from public.event_group sub
  join public.group_user_mapping gum on gum."group" = sub.parent_group
  where sub.access <> 'hidden'
    and gum."user" = (select auth.uid())
    and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole");
$$;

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
    g.access <> 'hidden' and (g.parent_group is null or public.is_full_member_of_group(g.parent_group)),
    g.access = 'open',
    (select m.role from public.group_user_mapping m where m."group" = g.id and m."user" = auth.uid())
  from public.events e
  join public.event_group g on g.id = e."group"
  where e.id = p_event
    and auth.uid() is not null
    and not public.is_guest();
$$;

drop view public.event_groups_view;
create view public.event_groups_view with (security_invoker = on) as
select eg.created_at,
  eg.description,
  eg.name,
  eg.color,
  eg.id,
  eg.access,
  eg.parent_group,
  gum.role
from public.event_group eg
left join public.group_user_mapping gum on eg.id = gum."group" and gum."user" = (select auth.uid());
grant select on public.event_groups_view to authenticated, service_role;

drop function public.create_group_with_user(text, text, text, boolean, boolean, uuid, public."GroupRole", uuid);
create function public.create_group_with_user(
  group_name text,
  group_description text,
  group_color text,
  group_access public.group_access,
  user_id uuid,
  role public."GroupRole",
  parent uuid default null
)
returns public.event_group
language plpgsql
set search_path = 'public', 'pg_temp'
as $$
declare
  new_group public.event_group;
begin
  insert into public.event_group (name, description, color, access, parent_group)
  values (group_name, group_description, group_color, group_access, parent)
  returning * into new_group;

  insert into public.group_user_mapping ("user", "group", role)
  values (user_id, new_group.id, role);

  return new_group;
exception
  when others then
    raise exception 'Fehler beim Erstellen der Gruppe: %', sqlerrm;
end;
$$;

alter table public.event_group
  drop column visible,
  drop column is_public,
  drop column need_request_to_join;
