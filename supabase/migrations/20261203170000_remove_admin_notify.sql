-- Remove the admin tool "Benachrichtigung senden": announcements replace it.
--
--   * Everyone who could send notifications (admin.notify_users, directly or through a group)
--     may post announcements instead (announcements.create).
--   * notifications.admin_notify_emit and the permission admin.notify_users go away.
--   * The notifications.notifications policies that let admin.notify_users holders read and change
--     everyone's notifications now check supabase.admin.

-- ---------------------------------------------------------------------
-- 1. Holders of admin.notify_users get announcements.create
-- ---------------------------------------------------------------------
insert into public.user_direct_grants("user", tenant, kind, key)
select g."user", g.tenant, 'perm', 'announcements.create'
from public.user_direct_grants g
where g.kind = 'perm' and g.key = 'admin.notify_users'
on conflict do nothing;

insert into public.group_permissions("group", permission)
select gp."group", 'announcements.create'
from public.group_permissions gp
where gp.permission = 'admin.notify_users'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 2. Policies on notifications.notifications: supabase.admin instead of admin.notify_users
-- ---------------------------------------------------------------------
drop policy if exists notifications_select on notifications.notifications;
drop policy if exists notifications_insert_admin on notifications.notifications;
drop policy if exists notifications_update on notifications.notifications;
drop policy if exists notifications_delete on notifications.notifications;
create policy notifications_select on notifications.notifications for select to authenticated
  using ("user" = (select auth.uid()) or (select authorize('supabase.admin'::text)));
create policy notifications_insert_admin on notifications.notifications for insert to authenticated
  with check ((select authorize('supabase.admin'::text)));
create policy notifications_update on notifications.notifications for update to authenticated
  using ("user" = (select auth.uid()) or (select authorize('supabase.admin'::text)))
  with check ("user" = (select auth.uid()) or (select authorize('supabase.admin'::text)));
create policy notifications_delete on notifications.notifications for delete to authenticated
  using ("user" = (select auth.uid()) or (select authorize('supabase.admin'::text)));

-- ---------------------------------------------------------------------
-- 3. Drop the RPC (all overloads) and the permission
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'notifications' and p.proname = 'admin_notify_emit'
  loop
    execute format('drop function %s', r.sig);
  end loop;
end;
$$;

-- user_direct_grants has no foreign key to permissions; group_permissions rows go with the
-- permission (on delete cascade).
delete from public.user_direct_grants where kind = 'perm' and key = 'admin.notify_users';
delete from public.permissions where name = 'admin.notify_users';
