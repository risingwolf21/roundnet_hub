-- Faster reads of events, attendance and group memberships: the policies looked up the user's memberships once per
-- row (security-definer functions with a row argument, which Postgres cannot cache). They now look them up once per
-- query: `x in (select f())` with a function without row arguments runs once and is hashed.
-- Visibility stays the same:
--   events / attendance: member (user, admin, trial) of the event's group, or full member (user, admin) of the parent
--   of a visible, public subgroup (is_user_in_group or is_parent_member_of_group / is_member_of_event or
--   is_parent_member_of_event before).

-- Groups the user is a member of (user, admin, trial): same rule as is_user_in_group().
create or replace function public.my_member_group_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select gum."group"
  from public.group_user_mapping gum
  where gum."user" = (select auth.uid())
    and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole", 'trial'::public."GroupRole");
$$;

-- Groups whose events the user sees: their own groups plus the visible, public subgroups of groups they are a full
-- member of (is_user_in_group() or is_parent_member_of_group()).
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
  where sub.visible
    and sub.is_public
    and gum."user" = (select auth.uid())
    and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole");
$$;

-- Events whose attendance the user sees (is_member_of_event() or is_parent_member_of_event()). Security definer like
-- those functions, so the events' own policies don't apply here.
create or replace function public.my_event_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id from public.events e where e."group" in (select public.my_event_group_ids());
$$;

revoke all on function public.my_member_group_ids() from public, anon;
revoke all on function public.my_event_group_ids() from public, anon;
revoke all on function public.my_event_ids() from public, anon;
grant execute on function public.my_member_group_ids() to authenticated;
grant execute on function public.my_event_group_ids() to authenticated;
grant execute on function public.my_event_ids() to authenticated;

drop policy if exists events_select on public.events;
create policy events_select on public.events for select to authenticated
  using ("group" in (select public.my_event_group_ids()));

drop policy if exists attendance_select on public.event_attendance_user_mapping;
create policy attendance_select on public.event_attendance_user_mapping for select to authenticated
  using (event in (select public.my_event_ids()));

drop policy if exists gum_select on public.group_user_mapping;
create policy gum_select on public.group_user_mapping for select to authenticated
  using (
    "user" = (select auth.uid())
    or "group" in (select public.my_member_group_ids())
    or (select public.authorize('supabase.admin'::text))
  );

drop policy if exists groups_select on public.event_group;
create policy groups_select on public.event_group for select to authenticated using (
  (parent_group is null and visible)
  or (is_public and parent_group is not null and public.is_full_member_of_group(parent_group))
  or id in (select public.my_member_group_ids())
  or (select public.authorize('supabase.admin'::text))
  or (select public.authorize('groups.manage.admin'::text))
);

drop policy if exists comments_select on public.event_comments;
create policy comments_select on public.event_comments for select to authenticated
  using ((select public.authorize('event.comment'::text)) and (is_full_member_of_event(event) or is_parent_member_of_event(event)));
