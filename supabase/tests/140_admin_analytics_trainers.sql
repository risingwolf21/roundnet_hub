-- 20261206200000_admin_analytics_trainers: trainings given per trainer and trainings without a trainer.
-- Counts past, not cancelled events in the period; the group filter includes subgroups.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@analytics-trainers.test')
FROM unnest(ARRAY['at_analyst','at_t1','at_t2','at_user']) n;
UPDATE public."user" SET name = 'AT ' || id::text WHERE id IN (
  tests.get_supabase_uid('at_t1'), tests.get_supabase_uid('at_t2'));

INSERT INTO public.permissions(name) VALUES ('admin.analytics.view') ON CONFLICT DO NOTHING;
INSERT INTO public.user_direct_grants("user", kind, key)
VALUES (tests.get_supabase_uid('at_analyst'), 'perm', 'admin.analytics.view');

\set parent '00000000-0000-0000-0000-0000000014a1'
\set sub    '00000000-0000-0000-0000-0000000014a2'
\set other  '00000000-0000-0000-0000-0000000014a3'
INSERT INTO public.event_group(id, name, visible, is_public, parent_group) VALUES
  (:'parent', 'AT Parent', true, true, NULL),
  (:'other',  'AT Other',  true, true, NULL);
INSERT INTO public.event_group(id, name, visible, is_public, parent_group) VALUES
  (:'sub', 'AT Sub', true, true, :'parent');

SELECT tests.authenticate_as_service_role();
-- All in 2001 so seed data never falls into the period.
INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group","isCancelled") VALUES
  ('at-1', 'AT 1', '', '2001-03-01 18:00', '2001-03-01 20:00', :'parent', false),
  ('at-2', 'AT 2', '', '2001-03-08 18:00', '2001-03-08 20:00', :'sub',    false),
  ('at-3', 'AT 3', '', '2001-03-15 18:00', '2001-03-15 20:00', :'other',  false),
  ('at-x', 'AT X', '', '2001-03-22 18:00', '2001-03-22 20:00', :'parent', true),
  ('at-0', 'AT 0', '', '2001-03-29 18:00', '2001-03-29 20:00', :'parent', false);

INSERT INTO public.event_attendance_user_mapping("user", event, state)
SELECT tests.get_supabase_uid(s.u), e.id, s.state::public."EventAttendance"
FROM (VALUES ('at_t1','at-1','AttendingAsTrainer'), ('at_t1','at-2','AttendingAsTrainer'),
             ('at_t1','at-3','AttendingAsTrainer'), ('at_t1','at-x','AttendingAsTrainer'),
             ('at_t2','at-2','AttendingAsTrainer'), ('at_t2','at-1','Attending'),
             ('at_t2','at-0','Attending')) AS s(u, "key", state)
JOIN public.events e ON e."key" = s."key";
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.authenticate_as('at_analyst');
SELECT results_eq(
  $$ SELECT user_id, trainer_count, last_trained FROM public.admin_analytics_trainer_ranking('2001-01-01', '2001-12-31') $$,
  $$ VALUES (tests.get_supabase_uid('at_t1'), 3::bigint, '2001-03-15 18:00'::timestamptz),
            (tests.get_supabase_uid('at_t2'), 1::bigint, '2001-03-08 18:00'::timestamptz) $$,
  'counts trainer answers on past, not cancelled events, most first, with the last date');
SELECT results_eq(
  $$ SELECT user_id, trainer_count FROM public.admin_analytics_trainer_ranking('2001-01-01', '2001-12-31', '00000000-0000-0000-0000-0000000014a1') $$,
  $$ VALUES (tests.get_supabase_uid('at_t1'), 2::bigint), (tests.get_supabase_uid('at_t2'), 1::bigint) $$,
  'group filter includes subgroups and leaves out other groups');
SELECT results_eq(
  $$ SELECT user_id, trainer_count FROM public.admin_analytics_trainer_ranking('2001-03-05', '2001-03-10') $$,
  $$ VALUES (tests.get_supabase_uid('at_t1'), 1::bigint), (tests.get_supabase_uid('at_t2'), 1::bigint) $$,
  'only events inside the period count');
SELECT is(public.admin_analytics_trainings_without_trainer('2001-01-01', '2001-12-31'), 1::bigint,
  'one past, not cancelled training had no trainer');
SELECT is(public.admin_analytics_trainings_without_trainer('2001-01-01', '2001-12-31', '00000000-0000-0000-0000-0000000014a3'), 0::bigint,
  'the other group had a trainer at every training');

SELECT tests.authenticate_as('at_user');
SELECT throws_ok($$ SELECT * FROM public.admin_analytics_trainer_ranking('2001-01-01', '2001-12-31') $$,
  '42501', 'forbidden', 'trainer ranking: regular user forbidden');
SELECT throws_ok($$ SELECT public.admin_analytics_trainings_without_trainer('2001-01-01', '2001-12-31') $$,
  '42501', 'forbidden', 'trainings without trainer: regular user forbidden');

SELECT tests.clear_authentication();
SELECT throws_ok($$ SELECT * FROM public.admin_analytics_trainer_ranking('2001-01-01', '2001-12-31') $$,
  '42501', NULL, 'trainer ranking: anon has no EXECUTE');

SELECT * FROM finish();
ROLLBACK;
