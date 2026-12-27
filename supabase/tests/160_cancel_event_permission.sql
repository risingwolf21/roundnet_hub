-- set_event_cancelled (20261227220000): event.cancel is enough to cancel and reinstate events of the
-- own group, and gives no other write access to events.
BEGIN;
SET LOCAL TIME ZONE 'UTC';

SELECT plan(9);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@cancel-test.local')
FROM unnest(ARRAY['ce_trainer','ce_member','ce_trial','ce_outsider']) n;

INSERT INTO public.event_group(id, name, access) VALUES
  ('a1600000-0000-0000-0000-000000000001', 'CE G', 'open');
INSERT INTO public.permissions(name) VALUES ('event.cancel') ON CONFLICT DO NOTHING;

INSERT INTO public.group_user_mapping("user","group",role) VALUES
  (tests.get_supabase_uid('ce_trainer'), 'a1600000-0000-0000-0000-000000000001', 'user'),
  (tests.get_supabase_uid('ce_member'),  'a1600000-0000-0000-0000-000000000001', 'user'),
  (tests.get_supabase_uid('ce_trial'),   'a1600000-0000-0000-0000-000000000001', 'trial');
INSERT INTO public.user_direct_grants("user", kind, key) VALUES
  (tests.get_supabase_uid('ce_trainer'),  'perm', 'event.cancel'),
  (tests.get_supabase_uid('ce_trial'),    'perm', 'event.cancel'),
  (tests.get_supabase_uid('ce_outsider'), 'perm', 'event.cancel');

INSERT INTO public.events(id, "key", title, description, recurrence, "startingDateTime", "endDateTime", "group") VALUES
  ('e1600000-0000-0000-0000-000000000001', 'ce-event', 'CE', '', 'None',
   now() + interval '1 day', now() + interval '1 day 2 hours', 'a1600000-0000-0000-0000-000000000001');

SELECT tests.authenticate_as('ce_trainer');
SELECT lives_ok($$ SELECT public.set_event_cancelled('e1600000-0000-0000-0000-000000000001', true) $$,
  'event.cancel alone may cancel');
SELECT is((SELECT "isCancelled" FROM public.events WHERE id = 'e1600000-0000-0000-0000-000000000001'), true,
  'the event is cancelled');
SELECT lives_ok($$ SELECT public.set_event_cancelled('e1600000-0000-0000-0000-000000000001', false) $$,
  'event.cancel alone may reinstate');
SELECT is((SELECT "isCancelled" FROM public.events WHERE id = 'e1600000-0000-0000-0000-000000000001'), false,
  'the event takes place again');
WITH u AS (UPDATE public.events SET title = 'x' WHERE id = 'e1600000-0000-0000-0000-000000000001' RETURNING 1)
SELECT is(count(*)::int, 0, 'event.cancel does not allow editing the event') FROM u;

SELECT tests.authenticate_as('ce_member');
SELECT throws_ok($$ SELECT public.set_event_cancelled('e1600000-0000-0000-0000-000000000001', true) $$,
  '42501', NULL, 'a member without event.cancel is rejected');
SELECT tests.authenticate_as('ce_trial');
SELECT throws_ok($$ SELECT public.set_event_cancelled('e1600000-0000-0000-0000-000000000001', true) $$,
  '42501', NULL, 'a trial member is rejected');
SELECT tests.authenticate_as('ce_outsider');
SELECT throws_ok($$ SELECT public.set_event_cancelled('e1600000-0000-0000-0000-000000000001', true) $$,
  '42501', NULL, 'event.cancel does not reach other groups');

SELECT tests.clear_authentication();
SET LOCAL ROLE anon;
SELECT throws_ok($$ SELECT public.set_event_cancelled('e1600000-0000-0000-0000-000000000001', true) $$,
  '42501', NULL, 'anon has no access');

SELECT * FROM finish();
ROLLBACK;
