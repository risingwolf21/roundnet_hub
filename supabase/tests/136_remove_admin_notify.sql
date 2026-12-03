-- Remove the admin tool "Benachrichtigung senden" (20261203170000_remove_admin_notify):
-- the RPC and the permission are gone, the notifications policies check supabase.admin, and
-- former holders of admin.notify_users may post announcements.
BEGIN;
SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- ---------------------------------------------------------------------------
-- A) Schema
-- ---------------------------------------------------------------------------
SELECT is(
  (SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'notifications' AND p.proname = 'admin_notify_emit'),
  0, 'notifications.admin_notify_emit is gone (all overloads)');

SELECT is((SELECT count(*)::int FROM public.permissions WHERE name = 'admin.notify_users'), 0,
  'the permission admin.notify_users is gone');

SELECT is(
  (SELECT count(*)::int FROM pg_policies
   WHERE coalesce(qual, '') || coalesce(with_check, '') LIKE '%admin.notify_users%'),
  0, 'no policy checks admin.notify_users anymore');

-- ---------------------------------------------------------------------------
-- B) Grant transfer. Nobody holds admin.notify_users on a fresh test database, so seed a direct
--    and a group holder and run the migration's step 1 again (same statements).
-- ---------------------------------------------------------------------------
SELECT tests.create_supabase_user(n, n || '@remove-notify.test')
FROM unnest(ARRAY['rn_notifier','rn_poster','rn_user','rn_superadmin']) n;

\set grp '00000000-0000-0000-0000-0000000b0136'
INSERT INTO public.event_group(id, name, visible, is_public) VALUES (:'grp', 'RN G', true, true);

INSERT INTO public.permissions(name) VALUES ('admin.notify_users');
INSERT INTO public.user_direct_grants("user", kind, key) VALUES
  (tests.get_supabase_uid('rn_notifier'), 'perm', 'admin.notify_users'),
  (tests.get_supabase_uid('rn_poster'), 'perm', 'admin.notify_users'),
  (tests.get_supabase_uid('rn_poster'), 'perm', 'announcements.create'),
  (tests.get_supabase_uid('rn_superadmin'), 'perm', 'supabase.admin');
INSERT INTO public.group_permissions("group", permission) VALUES (:'grp', 'admin.notify_users');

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

SELECT is(
  (SELECT count(*)::int FROM public.user_direct_grants
   WHERE kind = 'perm' AND key = 'announcements.create'
     AND "user" IN (tests.get_supabase_uid('rn_notifier'), tests.get_supabase_uid('rn_poster'))),
  2, 'direct holders get announcements.create once, even when they already had it');

SELECT is(
  (SELECT count(*)::int FROM public.group_permissions WHERE "group" = :'grp' AND permission = 'announcements.create'),
  1, 'groups holding admin.notify_users get announcements.create');

-- ---------------------------------------------------------------------------
-- C) notifications.notifications: own rows, or supabase.admin for all
-- ---------------------------------------------------------------------------
SELECT notifications.notify_emit(ARRAY[tests.get_supabase_uid('rn_user')], 'rn.test', 't', 'b', '{}'::jsonb,
                                 NULL, NULL, 'normal', NULL, NULL);

SELECT tests.authenticate_as('rn_user');
SELECT is((SELECT count(*)::int FROM notifications.notifications WHERE topic = 'rn.test'), 1,
  'a user sees their own notification');

SELECT tests.authenticate_as('rn_notifier');
SELECT is((SELECT count(*)::int FROM notifications.notifications WHERE topic = 'rn.test'), 0,
  'a former notify_users holder does not see other people''s notifications');

SELECT tests.authenticate_as('rn_superadmin');
SELECT is((SELECT count(*)::int FROM notifications.notifications WHERE topic = 'rn.test'), 1,
  'supabase.admin sees other people''s notifications');

SELECT * FROM finish();
ROLLBACK;
