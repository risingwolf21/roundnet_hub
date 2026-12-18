-- 20261218120000_event_access_info: someone outside an event's group gets the event title, time and
-- group (with how to join) for the "join this group" page; deleted events, signed-out users and
-- guests get nothing.
BEGIN;
SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

\set open_grp '00000000-0000-0000-0000-0000000149a1'
\set req_grp '00000000-0000-0000-0000-0000000149a2'
\set hidden_grp '00000000-0000-0000-0000-0000000149a3'
INSERT INTO public.event_group(id, name, visible, is_public, need_request_to_join) VALUES
  (:'open_grp', 'EAI Open', true, true, false),
  (:'req_grp', 'EAI Request', true, true, true),
  (:'hidden_grp', 'EAI Hidden', false, false, false);
INSERT INTO public.group_user_mapping("user", "group", role) VALUES
  (tests.get_supabase_uid('user_1a'), :'open_grp', 'admin'),
  (tests.get_supabase_uid('user_1a'), :'req_grp', 'admin'),
  (tests.get_supabase_uid('user_1a'), :'hidden_grp', 'admin'),
  (tests.get_supabase_uid('user_2b'), :'req_grp', 'joinRequested');

INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group")
VALUES ('eai-open','Open training','—', '2026-12-20 18:00+00', '2026-12-20 20:00+00', :'open_grp') RETURNING id AS e_open \gset
INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group")
VALUES ('eai-req','Request training','—', '2026-12-21 18:00+00', '2026-12-21 20:00+00', :'req_grp') RETURNING id AS e_req \gset
INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group")
VALUES ('eai-hidden','Hidden training','—', '2026-12-22 18:00+00', '2026-12-22 20:00+00', :'hidden_grp') RETURNING id AS e_hidden \gset

SELECT tests.authenticate_as('user_2b');
SELECT is((SELECT count(*)::int FROM public.events WHERE id = :'e_open'::uuid), 0, 'outsiders cannot read the event itself');
SELECT results_eq(
  format($$ SELECT event_title, starting_date_time, group_name, findable, can_join_directly, my_role::text FROM public.event_access_info(%L) $$, :'e_open'),
  $$ VALUES ('Open training'::text, '2026-12-20 18:00+00'::timestamptz, 'EAI Open'::text, true, true, NULL::text) $$,
  'an open group: title, time, group, findable and joinable directly'
);
SELECT results_eq(
  format($$ SELECT can_join_directly, my_role::text FROM public.event_access_info(%L) $$, :'e_req'),
  $$ VALUES (false, 'joinRequested'::text) $$,
  'a group that needs a request: not joinable directly, and a sent request shows up'
);
SELECT results_eq(
  format($$ SELECT group_name, findable FROM public.event_access_info(%L) $$, :'e_hidden'),
  $$ VALUES ('EAI Hidden'::text, false) $$,
  'a hidden group: the name is shown, but it is not findable'
);
SELECT is_empty(
  $$ SELECT * FROM public.event_access_info('00000000-0000-0000-0000-00000000dead') $$,
  'an unknown or deleted event gives nothing'
);

-- Guests (anonymous trial users) get nothing.
SELECT set_config('request.jwt.claims',
  json_build_object('sub', tests.get_supabase_uid('user_2b'), 'role', 'authenticated', 'is_anonymous', true)::text, true);
SELECT is_empty(format($$ SELECT * FROM public.event_access_info(%L) $$, :'e_open'), 'guests get nothing');

SELECT tests.clear_authentication();
SELECT throws_ok(
  format($$ SELECT * FROM public.event_access_info(%L) $$, :'e_open'),
  '42501', NULL, 'signed-out users may not call it'
);

RESET ROLE;
SELECT ok(
  NOT has_function_privilege('anon', 'public.event_access_info(uuid)', 'execute'),
  'anon has no execute right'
);

SELECT * FROM finish();
ROLLBACK;
