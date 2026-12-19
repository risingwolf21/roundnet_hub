-- 20261219120000_grants_live_signal: any change to a user's direct grants, memberships or their groups' permissions
-- and features bumps that user's row in user_grants_changed (the live grants signal), and each user sees only theirs.
BEGIN;
SELECT plan(9);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@grants-signal.test')
FROM unnest(ARRAY['gs_a','gs_b']) n;

INSERT INTO public.permissions(name) VALUES ('event.edit') ON CONFLICT DO NOTHING;
INSERT INTO public.features(name) VALUES ('items') ON CONFLICT DO NOTHING;

\set grp '00000000-0000-0000-0000-0000000015b1'
INSERT INTO public.event_group(id, name, visible, is_public) VALUES (:'grp', 'GS Group', true, true);

-- Direct grant added and removed.
INSERT INTO public.user_direct_grants("user", kind, key) VALUES (tests.get_supabase_uid('gs_a'), 'feat', 'items');
SELECT ok(EXISTS (SELECT 1 FROM public.user_grants_changed WHERE "user" = tests.get_supabase_uid('gs_a')), 'a direct grant bumps the user');
DELETE FROM public.user_grants_changed;
DELETE FROM public.user_direct_grants WHERE "user" = tests.get_supabase_uid('gs_a');
SELECT ok(EXISTS (SELECT 1 FROM public.user_grants_changed WHERE "user" = tests.get_supabase_uid('gs_a')), 'removing a direct grant bumps the user');

-- Membership.
DELETE FROM public.user_grants_changed;
INSERT INTO public.group_user_mapping("user", "group", role) VALUES (tests.get_supabase_uid('gs_b'), :'grp', 'user');
SELECT is((SELECT array_agg("user") FROM public.user_grants_changed), ARRAY[tests.get_supabase_uid('gs_b')], 'joining a group bumps only that user');

-- Group permissions and features reach every member, nobody else.
DELETE FROM public.user_grants_changed;
INSERT INTO public.group_features("group", feature) VALUES (:'grp', 'items');
SELECT is((SELECT array_agg("user") FROM public.user_grants_changed), ARRAY[tests.get_supabase_uid('gs_b')], 'a group feature bumps the group''s members');
DELETE FROM public.user_grants_changed;
DELETE FROM public.group_features WHERE "group" = :'grp';
SELECT is((SELECT array_agg("user") FROM public.user_grants_changed), ARRAY[tests.get_supabase_uid('gs_b')], 'removing a group feature bumps the group''s members');
DELETE FROM public.user_grants_changed;
INSERT INTO public.group_permissions("group", permission) VALUES (:'grp', 'event.edit');
SELECT is((SELECT array_agg("user") FROM public.user_grants_changed), ARRAY[tests.get_supabase_uid('gs_b')], 'a group permission bumps the group''s members');

-- Leaving the group.
DELETE FROM public.user_grants_changed;
DELETE FROM public.group_user_mapping WHERE "group" = :'grp';
SELECT is((SELECT array_agg("user") FROM public.user_grants_changed), ARRAY[tests.get_supabase_uid('gs_b')], 'leaving a group bumps the user');

-- Each user sees only their own row and cannot write.
INSERT INTO public.user_direct_grants("user", kind, key) VALUES (tests.get_supabase_uid('gs_a'), 'feat', 'items');
SELECT tests.authenticate_as('gs_a');
SELECT is((SELECT array_agg("user") FROM public.user_grants_changed), ARRAY[tests.get_supabase_uid('gs_a')], 'a user sees only their own signal row');
SELECT throws_ok(
  $$ UPDATE public.user_grants_changed SET changed_at = now() $$,
  '42501', NULL, 'users cannot write the signal'
);

SELECT * FROM finish();
ROLLBACK;
