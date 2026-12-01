-- Muting a topic for a recurring event series (scope_type 'event_series'):
-- applies to every event of that series, not to other events, and a per-event setting
-- still wins over the series one.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(5);

\set tenant '00000000-0000-0000-0000-000000000000'
\set sid    '00000000-0000-0000-0000-0000000005e1'
\set ev1    '00000000-0000-0000-0000-0000000005a1'
\set ev2    '00000000-0000-0000-0000-0000000005a2'
\set other  '00000000-0000-0000-0000-0000000005b1'

INSERT INTO public.event_series(id, key, "group", title, rrule, dtstart, duration)
VALUES (:'sid'::uuid, :'sid'::text, '00000000-0000-0000-0000-000000000042', 'S',
        'FREQ=WEEKLY;INTERVAL=1;BYDAY=WE', now(), interval '2 hours');

INSERT INTO public.events (id, "title", "startingDateTime", "endDateTime", "group", series_id) VALUES
  (:'ev1'::uuid,   'Serie 1', now() + interval '1 day', now() + interval '1 day 2 hours', '00000000-0000-0000-0000-000000000042', :'sid'::uuid),
  (:'ev2'::uuid,   'Serie 2', now() + interval '8 day', now() + interval '8 day 2 hours', '00000000-0000-0000-0000-000000000042', :'sid'::uuid),
  (:'other'::uuid, 'Einzeln', now() + interval '2 day', now() + interval '2 day 2 hours', '00000000-0000-0000-0000-000000000042', NULL);

-- user_1a mutes comments for the series and turns them back on for ev2 only.
SELECT tests.authenticate_as('user_1a');
SELECT notifications.set_notification_pref('event.comment.created', false, 'webpush', 'event_series', :'sid'::uuid);
SELECT notifications.set_notification_pref('event.comment.created', true, 'webpush', 'event', :'ev2'::uuid);
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT is(
  notifications.is_topic_enabled_for_user(tests.get_supabase_uid('user_1a'), :'tenant'::uuid, 'event.comment.created', 'event', :'ev1'::uuid),
  false, 'a series mute applies to an event of that series');
SELECT is(
  notifications.is_topic_enabled_for_user(tests.get_supabase_uid('user_1a'), :'tenant'::uuid, 'event.comment.created', 'event', :'ev2'::uuid),
  true, 'a per-event setting wins over the series mute');
SELECT is(
  notifications.is_topic_enabled_for_user(tests.get_supabase_uid('user_1a'), :'tenant'::uuid, 'event.comment.created', 'event', :'other'::uuid),
  true, 'a series mute does not touch events outside the series');
SELECT is(
  notifications.is_topic_enabled_for_user(tests.get_supabase_uid('user_1a'), :'tenant'::uuid, 'event.updated', 'event', :'ev1'::uuid),
  true, 'a series mute only covers the muted topic');

-- End-to-end: a comment on ev1 notifies attending user_2a but not user_1a.
INSERT INTO public.event_attendance_user_mapping ("user", "state", "event") VALUES
  (tests.get_supabase_uid('user_1a'), 'Attending', :'ev1'::uuid),
  (tests.get_supabase_uid('user_2a'), 'Attending', :'ev1'::uuid);
INSERT INTO public.event_comments ("user", "comment", "displayName", "event")
VALUES (tests.get_supabase_uid('user_1b'), 'Hallo', 'Test', :'ev1'::uuid);

SELECT results_eq(
  $$ SELECT "user" FROM notifications.notifications
      WHERE topic = 'event.comment.created' AND source_id = '00000000-0000-0000-0000-0000000005a1' $$,
  $$ VALUES (tests.get_supabase_uid('user_2a')) $$,
  'a comment in a muted series only notifies members who did not mute it');

SELECT * FROM finish();
ROLLBACK;
