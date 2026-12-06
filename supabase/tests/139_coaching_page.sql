-- 20261206120000_coaching_page: a coach (member of the parent group with event.signup.trainer)
-- may answer as trainer on trainings of a visible subgroup without being a member of it, and take
-- it back. Other answers, private subgroups and parent members without the right stay refused.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(11);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@coaching.test')
FROM unnest(ARRAY['co_coach','co_parent']) n;

CREATE FUNCTION pg_temp.u(text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT tests.get_supabase_uid($1) $$;

\set parent  '00000000-0000-0000-0000-0000000013c1'
\set sub     '00000000-0000-0000-0000-0000000013c2'
\set private '00000000-0000-0000-0000-0000000013c3'

INSERT INTO public.event_group(id, name, visible, is_public, parent_group) VALUES
  (:'parent', 'CO Parent', true, true, NULL);
INSERT INTO public.event_group(id, name, visible, is_public, parent_group) VALUES
  (:'sub',     'CO Sub',     true, true,  :'parent'),
  (:'private', 'CO Private', true, false, :'parent');

INSERT INTO public.group_user_mapping("user","group",role) VALUES
  (pg_temp.u('co_coach'),  :'parent', 'user'),
  (pg_temp.u('co_parent'), :'parent', 'user');

INSERT INTO public.permissions(name) VALUES ('event.signup.trainer'), ('event.signup') ON CONFLICT DO NOTHING;
INSERT INTO public.user_direct_grants("user", kind, key) VALUES
  (pg_temp.u('co_coach'),  'perm', 'event.signup.trainer'),
  (pg_temp.u('co_coach'),  'perm', 'event.signup'),
  (pg_temp.u('co_parent'), 'perm', 'event.signup');

INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group","maxAttendees")
VALUES ('co-sub','Sub','—', now()+interval '1 day', now()+interval '1 day 2 hours', :'sub', 1) RETURNING id AS es \gset
INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group")
VALUES ('co-private','Private','—', now()+interval '1 day', now()+interval '1 day 2 hours', :'private') RETURNING id AS ep \gset

-- A) Coach: one tap as trainer on the subgroup's training, then take it back.
SELECT tests.authenticate_as('co_coach');
SELECT is((SELECT public.is_coach_of_event(:'es')), true, 'parent member with event.signup.trainer coaches the subgroup event');
SELECT is((SELECT state::text FROM public.update_attendance(:'es', pg_temp.u('co_coach'), 'AttendingAsTrainer') LIMIT 1),
  'AttendingAsTrainer', 'coach signs up as trainer without subgroup membership');
SELECT is((SELECT user_state::text FROM public.events_user_view WHERE id = :'es'::uuid), 'AttendingAsTrainer', 'the answer shows in events_user_view');
SELECT is((SELECT state::text FROM public.update_attendance(:'es', pg_temp.u('co_coach'), 'Unanswered') LIMIT 1),
  'Unanswered', 'coach can undo it');
SELECT is((SELECT state::text FROM public.update_attendance(:'es', pg_temp.u('co_coach'), 'Declined') LIMIT 1),
  'Declined', 'coach can withdraw');
SELECT throws_ok(
  format($$SELECT public.update_attendance(%L, %L, 'Attending')$$, :'es', pg_temp.u('co_coach')),
  '42501', NULL, 'coach cannot attend as player without membership');
SELECT throws_ok(
  format($$INSERT INTO public.event_attendance_user_mapping("user", event, state) VALUES (%L, %L, 'Attending')$$,
         pg_temp.u('co_coach'), :'ep'),
  '42501', NULL, 'nor write directly to a private subgroup event');
SELECT throws_ok(
  format($$SELECT public.update_attendance(%L, %L, 'AttendingAsTrainer')$$, :'ep', pg_temp.u('co_coach')),
  '42501', NULL, 'private subgroup trainings are not coached from the parent');
SELECT throws_ok(
  format($$SELECT public.update_attendance(%L, %L, 'AttendingAsTrainer')$$, :'es', pg_temp.u('co_parent')),
  '42501', NULL, 'coach cannot answer for someone else');

-- B) Parent member without the trainer right: still view only.
SELECT tests.authenticate_as('co_parent');
SELECT is((SELECT public.is_coach_of_event(:'es')), false, 'without event.signup.trainer nobody is a coach');
SELECT throws_ok(
  format($$SELECT public.update_attendance(%L, %L, 'AttendingAsTrainer')$$, :'es', pg_temp.u('co_parent')),
  '42501', NULL, 'parent member without the right cannot sign up as trainer');

SELECT * FROM finish();
ROLLBACK;
