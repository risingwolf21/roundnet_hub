-- Follow-ups to 20261219100000_rls_group_lookup_once and the notifications list limit (performance research):
-- 1. groups_select still checked full membership of the parent group once per row; now once per query.
-- 2. The notifications list loads the user's newest 100: an index on (user, created_at desc) serves it directly.

-- Groups the user is a full member of (user, admin): same rule as is_full_member_of_group().
create or replace function public.my_full_member_group_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select gum."group"
  from public.group_user_mapping gum
  where gum."user" = (select auth.uid())
    and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole");
$$;

revoke all on function public.my_full_member_group_ids() from public, anon;
grant execute on function public.my_full_member_group_ids() to authenticated;

drop policy if exists groups_select on public.event_group;
create policy groups_select on public.event_group for select to authenticated using (
  (parent_group is null and visible)
  or (is_public and parent_group is not null and parent_group in (select public.my_full_member_group_ids()))
  or id in (select public.my_member_group_ids())
  or (select public.authorize('supabase.admin'::text))
  or (select public.authorize('groups.manage.admin'::text))
);

create index if not exists idx_notifications_user_created_at
  on notifications.notifications ("user", created_at desc);
