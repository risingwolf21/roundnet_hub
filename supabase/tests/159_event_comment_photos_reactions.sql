-- Event chat photos and reactions (20261224180000_event_comment_photos_reactions): at most 4 photos in the
-- event's own folder, the private storage bucket, who reacts and sees reactions, the push for a message with
-- only photos and the list of orphaned files for the nightly cleanup.
BEGIN;
SELECT plan(21);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@comment-photos.test')
FROM unnest(ARRAY['cp_writer','cp_member','cp_outsider']) n;

\set grp '00000000-0000-0000-0000-0000000c0001'
\set ev '00000000-0000-0000-0000-0000000c1001'
\set other '00000000-0000-0000-0000-0000000c1002'
\set msg '00000000-0000-0000-0000-0000000c2001'

INSERT INTO public.event_group(id, name, access) VALUES (:'grp', 'Chat photos', 'hidden');
INSERT INTO public.group_user_mapping("user", "group", role) VALUES
  (tests.get_supabase_uid('cp_writer'), :'grp', 'user'),
  (tests.get_supabase_uid('cp_member'), :'grp', 'user');
INSERT INTO public.user_direct_grants("user", kind, key)
SELECT tests.get_supabase_uid(n), 'perm', 'event.comment' FROM unnest(ARRAY['cp_writer','cp_member','cp_outsider']) n;
INSERT INTO public.events(id, title, description, "group", "startingDateTime", "endDateTime") VALUES
  (:'ev', 'Chat', '', :'grp', now() + interval '1 day', now() + interval '1 day 2 hours'),
  (:'other', 'Other', '', :'grp', now() + interval '1 day', now() + interval '1 day 2 hours');
INSERT INTO public.event_attendance_user_mapping("user", event, state) VALUES
  (tests.get_supabase_uid('cp_member'), :'ev', 'Attending');

-- ---------------------------------------------------------------------------
-- A) Photos of a message
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('cp_writer');
SELECT lives_ok(format($$ INSERT INTO public.event_comments(id, "user", event, comment, images)
                          VALUES (%L, auth.uid(), %L, '', ARRAY[%L, %L]) $$, :'msg', :'ev', :'ev' || '/a1.jpg', :'ev' || '/a2.jpg'),
  'a message can be photos only');
SELECT throws_ok(format($$ INSERT INTO public.event_comments("user", event, comment, images)
                           VALUES (auth.uid(), %L, 'x', ARRAY[%L]) $$, :'ev', :'other' || '/a1.jpg'),
  '23514', NULL, 'a photo must lie in the folder of its event');
SELECT throws_ok(format($$ INSERT INTO public.event_comments("user", event, comment, images)
                           VALUES (auth.uid(), %L, 'x', array_fill(%L::text, ARRAY[5])) $$, :'ev', :'ev' || '/a1.jpg'),
  '23514', NULL, 'a message has at most 4 photos');
SELECT lives_ok(format($$ INSERT INTO public.event_comments("user", event, comment) VALUES (auth.uid(), %L, 'Text') $$, :'ev'),
  'a message without photos still works');

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT ok((SELECT body LIKE '%: 📷' FROM notifications.notifications
           WHERE "user" = tests.get_supabase_uid('cp_member') AND data->>'comment' = :'msg'),
  'the push of a message with only photos shows a camera');

-- ---------------------------------------------------------------------------
-- B) Reactions
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('cp_member');
SELECT lives_ok(format($$ INSERT INTO public.event_comment_reactions(comment, emoji) VALUES (%L, '👍') $$, :'msg'),
  'a member reacts');
SELECT throws_ok(format($$ INSERT INTO public.event_comment_reactions(comment, emoji) VALUES (%L, '🎉') $$, :'msg'),
  '23505', NULL, 'one reaction per person');
SELECT lives_ok(format($$ UPDATE public.event_comment_reactions SET emoji = '🎉' WHERE comment = %L $$, :'msg'),
  'and may switch it');
SELECT throws_ok(format($$ UPDATE public.event_comment_reactions SET emoji = '🍕' WHERE comment = %L $$, :'msg'),
  '23514', NULL, 'only the six emojis');
SELECT throws_ok(format($$ INSERT INTO public.event_comment_reactions(comment, "user", emoji) VALUES (%L, %L, '👍') $$,
                        :'msg', tests.get_supabase_uid('cp_writer')),
  '42501', NULL, 'nobody reacts for someone else');

SELECT tests.authenticate_as('cp_writer');
DELETE FROM public.event_comment_reactions WHERE comment = :'msg'::uuid;
SELECT is((SELECT string_agg(emoji, '') FROM public.event_comment_reactions WHERE comment = :'msg'::uuid), '🎉',
  'the writer sees the reaction and cannot remove it');

SELECT tests.authenticate_as('cp_outsider');
SELECT is((SELECT count(*)::int FROM public.event_comment_reactions), 0, 'people outside the group see no reactions');
SELECT throws_ok(format($$ INSERT INTO public.event_comment_reactions(comment, emoji) VALUES (%L, '👍') $$, :'msg'),
  '42501', NULL, 'and cannot react');

-- ---------------------------------------------------------------------------
-- C) Storage
-- ---------------------------------------------------------------------------
SELECT throws_ok(format($$ INSERT INTO storage.objects(bucket_id, name) VALUES ('event-comment', %L) $$, :'ev' || '/e1.jpg'),
  '42501', NULL, 'storage: outsiders cannot upload');

SELECT tests.authenticate_as('cp_writer');
SELECT lives_ok(format($$ INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES
                          ('event-comment', %L, auth.uid()::text), ('event-comment', %L, auth.uid()::text) $$,
                       :'ev' || '/a1.jpg', :'ev' || '/dead.jpg'),
  'storage: members upload into the folder of their event');
SELECT throws_ok($$ INSERT INTO storage.objects(bucket_id, name) VALUES ('event-comment', 'not-a-uuid/a.jpg') $$,
  '42501', NULL, 'storage: only into a folder named like an event');

SELECT tests.authenticate_as('cp_member');
SELECT is((SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'event-comment'), 2, 'storage: members see the files');
SELECT tests.authenticate_as('cp_outsider');
SELECT is((SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'event-comment'), 0, 'storage: outsiders see none');

-- ---------------------------------------------------------------------------
-- D) Orphans for the nightly cleanup, and reactions of a deleted message
-- ---------------------------------------------------------------------------
SELECT throws_ok($$ SELECT public.event_comment_orphan_images() $$, '42501', NULL, 'only the cleanup lists orphans');
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
UPDATE storage.objects SET created_at = now() - interval '2 days' WHERE bucket_id = 'event-comment' AND name LIKE :'ev' || '%';
SELECT is((SELECT array_agg(x) FROM public.event_comment_orphan_images() x WHERE x LIKE :'ev' || '%'), ARRAY[:'ev' || '/dead.jpg'],
  'the cleanup lists only files no message uses');
DELETE FROM public.event_comments WHERE id = :'msg'::uuid;
SELECT is((SELECT count(*)::int FROM public.event_comment_reactions WHERE comment = :'msg'::uuid), 0,
  'the reactions go with their message');

SELECT * FROM finish();
ROLLBACK;
