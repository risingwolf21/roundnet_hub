-- 20261219100000_rls_group_lookup_once: events, attendance and memberships look up the user's groups once per query.
-- Pins the visibility rules of the rewritten policies (member, trial, join request, parent member, outsider) and that
-- the hot policies no longer call a membership function per row.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(16);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@rls-once.test')
FROM unnest(ARRAY['ro_member','ro_trial','ro_req','ro_parent','ro_out']) n;

\set grp    '00000000-0000-0000-0000-0000000015a1'
\set parent '00000000-0000-0000-0000-0000000015a2'
\set sub    '00000000-0000-0000-0000-0000000015a3'

INSERT INTO public.event_group(id, name, visible, is_public, parent_group) VALUES
  (:'grp',    'RO Group',  true, true, NULL),
  (:'parent', 'RO Parent', true, true, NULL);
INSERT INTO public.event_group(id, name, visible, is_public, parent_group) VALUES
  (:'sub', 'RO Sub', true, true, :'parent');

INSERT INTO public.group_user_mapping("user","group",role) VALUES
  (tests.get_supabase_uid('ro_member'), :'grp',    'user'),
  (tests.get_supabase_uid('ro_trial'),  :'grp',    'trial'),
  (tests.get_supabase_uid('ro_req'),    :'grp',    'joinRequested'),
  (tests.get_supabase_uid('ro_parent'), :'parent', 'admin');

INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group", trials_open)
VALUES ('ro-grp','Group','—', now()+interval '1 day', now()+interval '1 day 2 hours', :'grp', true) RETURNING id AS eg \gset
INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group")
VALUES ('ro-sub','Sub','—', now()+interval '1 day', now()+interval '1 day 2 hours', :'sub') RETURNING id AS es \gset

INSERT INTO public.event_attendance_user_mapping("user", event, state) VALUES
  (tests.get_supabase_uid('ro_member'), :'eg', 'Attending');

SELECT tests.authenticate_as('ro_member');
SELECT is((SELECT count(*)::int FROM public.events WHERE id IN (:'eg'::uuid, :'es'::uuid)), 1, 'member sees the events of their group only');
SELECT is((SELECT count(*)::int FROM public.event_attendance_user_mapping WHERE event = :'eg'::uuid), 1, 'member sees the attendance');
SELECT is((SELECT count(*)::int FROM public.group_user_mapping WHERE "group" = :'grp'::uuid), 3, 'member sees all memberships of their group');

SELECT tests.authenticate_as('ro_trial');
SELECT is((SELECT count(*)::int FROM public.events WHERE id = :'eg'::uuid), 1, 'trial member sees an event open for trials');
SELECT is((SELECT count(*)::int FROM public.event_attendance_user_mapping WHERE event = :'eg'::uuid), 1, 'and its attendance');

SELECT tests.authenticate_as('ro_req');
SELECT is((SELECT count(*)::int FROM public.events WHERE id = :'eg'::uuid), 0, 'join request does not see the events');
SELECT is((SELECT count(*)::int FROM public.event_attendance_user_mapping WHERE event = :'eg'::uuid), 0, 'nor the attendance');
SELECT is((SELECT count(*)::int FROM public.group_user_mapping WHERE "group" = :'grp'::uuid), 1, 'only their own membership');

SELECT tests.authenticate_as('ro_parent');
SELECT is((SELECT count(*)::int FROM public.events WHERE id IN (:'eg'::uuid, :'es'::uuid)), 1, 'parent admin sees the subgroup event only');
SELECT is((SELECT count(*)::int FROM public.event_group WHERE id = :'sub'::uuid), 1, 'and the subgroup');

SELECT tests.authenticate_as('ro_out');
SELECT is((SELECT count(*)::int FROM public.events WHERE id IN (:'eg'::uuid, :'es'::uuid)), 0, 'outsider sees no events');
SELECT is((SELECT count(*)::int FROM public.group_user_mapping WHERE "group" = :'grp'::uuid), 0, 'nor memberships');

-- Joining takes effect in the next query (the lookup is per query, not cached across them).
RESET ROLE;
INSERT INTO public.group_user_mapping("user","group",role) VALUES (tests.get_supabase_uid('ro_out'), :'grp', 'user');
SELECT tests.authenticate_as('ro_out');
SELECT is((SELECT count(*)::int FROM public.events WHERE id = :'eg'::uuid), 1, 'a new member sees the events right away');

-- The hot policies must not call a membership function with a row argument again.
RESET ROLE;
SELECT unalike((SELECT qual FROM pg_policies WHERE tablename = 'events' AND policyname = 'events_select'), '%is_user_in_group(%', 'events_select: no per-row group check');
SELECT unalike((SELECT qual FROM pg_policies WHERE tablename = 'event_attendance_user_mapping' AND policyname = 'attendance_select'), '%is_member_of_event(%', 'attendance_select: no per-row event check');
SELECT unalike((SELECT qual FROM pg_policies WHERE tablename = 'group_user_mapping' AND policyname = 'gum_select'), '%is_user_in_group(%', 'gum_select: no per-row group check');

SELECT * FROM finish();
ROLLBACK;
