-- 20261219130000_groups_select_once_and_notifications_index: groups_select looks up full memberships once per query
-- with the same visibility, and the notifications list has its (user, created_at desc) index.
BEGIN;
SELECT plan(7);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@groups-once.test')
FROM unnest(ARRAY['go_full','go_trial','go_out']) n;

\set parent '00000000-0000-0000-0000-0000000015d1'
\set pub    '00000000-0000-0000-0000-0000000015d2'
\set priv   '00000000-0000-0000-0000-0000000015d3'

INSERT INTO public.event_group(id, name, visible, is_public, parent_group) VALUES (:'parent', 'GO Parent', true, true, NULL);
INSERT INTO public.event_group(id, name, visible, is_public, parent_group) VALUES
  (:'pub',  'GO Public Sub',  false, true,  :'parent'),
  (:'priv', 'GO Private Sub', false, false, :'parent');

INSERT INTO public.group_user_mapping("user","group",role) VALUES
  (tests.get_supabase_uid('go_full'),  :'parent', 'user'),
  (tests.get_supabase_uid('go_trial'), :'parent', 'trial');

SELECT tests.authenticate_as('go_full');
SELECT is((SELECT count(*)::int FROM public.event_group WHERE id = :'pub'::uuid), 1, 'a full member of the parent sees its public subgroup');
SELECT is((SELECT count(*)::int FROM public.event_group WHERE id = :'priv'::uuid), 0, 'but not a non-public one');

SELECT tests.authenticate_as('go_trial');
SELECT is((SELECT count(*)::int FROM public.event_group WHERE id = :'pub'::uuid), 0, 'a trial member of the parent does not see the subgroup');

SELECT tests.authenticate_as('go_out');
SELECT is((SELECT count(*)::int FROM public.event_group WHERE id = :'parent'::uuid), 1, 'anyone sees a visible top-level group');
SELECT is((SELECT count(*)::int FROM public.event_group WHERE id = :'pub'::uuid), 0, 'an outsider does not see the subgroup');

RESET ROLE;
SELECT unalike((SELECT qual FROM pg_policies WHERE tablename = 'event_group' AND policyname = 'groups_select'), '%is_full_member_of_group(%', 'groups_select: no per-row membership check');
SELECT has_index('notifications', 'notifications', 'idx_notifications_user_created_at', 'notifications have a (user, created_at desc) index');

SELECT * FROM finish();
ROLLBACK;
