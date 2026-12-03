-- Announcement reactions and comments (20261203160000_announcement_comments): only people who see the
-- announcement react and comment, one reaction per person from six emojis, one reply level, the
-- comments switch, who may delete a comment and who gets the comment push.
BEGIN;
SELECT plan(27);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@announcement-comments.test')
FROM unnest(ARRAY['ac_author','ac_member','ac_member2','ac_admin','ac_outsider']) n;

\set ga '00000000-0000-0000-0000-0000000ac001'

INSERT INTO public.event_group(id, name, visible, is_public) VALUES (:'ga', 'AnnC A', true, true);
INSERT INTO public.features(name) VALUES ('announcements') ON CONFLICT DO NOTHING;
INSERT INTO public.group_features("group", feature) VALUES (:'ga', 'announcements') ON CONFLICT DO NOTHING;

INSERT INTO public.group_user_mapping("user", "group", role) VALUES
  (tests.get_supabase_uid('ac_author'), :'ga', 'user'),
  (tests.get_supabase_uid('ac_member'), :'ga', 'user'),
  (tests.get_supabase_uid('ac_member2'), :'ga', 'user'),
  (tests.get_supabase_uid('ac_admin'), :'ga', 'admin');

INSERT INTO public.user_direct_grants("user", kind, key) VALUES
  (tests.get_supabase_uid('ac_author'), 'perm', 'announcements.create');

SELECT tests.authenticate_as('ac_author');
SELECT public.create_announcement('Spieltag', 'Treffpunkt 8:15 Uhr.', ARRAY[:'ga']::uuid[]) AS ann \gset
SELECT public.create_announcement('Hallenzeiten', '', ARRAY[:'ga']::uuid[]) AS ann2 \gset

-- ---------------------------------------------------------------------------
-- A) Reactions
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('ac_member');
SELECT lives_ok(format($$ INSERT INTO public.announcement_reactions(announcement, emoji) VALUES (%L, '👍') $$, :'ann'),
  'a member reacts');
SELECT throws_ok(format($$ INSERT INTO public.announcement_reactions(announcement, emoji) VALUES (%L, '🎉') $$, :'ann'),
  '23505', NULL, 'one reaction per person');
SELECT throws_ok(format($$ INSERT INTO public.announcement_reactions(announcement, emoji) VALUES (%L, '🙈') $$, :'ann2'),
  '23514', NULL, 'only the six emojis are allowed');
UPDATE public.announcement_reactions SET emoji = '💪' WHERE announcement = :'ann'::uuid;
SELECT is((SELECT emoji FROM public.announcement_reactions WHERE announcement = :'ann'::uuid), '💪',
  'picking another emoji replaces the reaction');
SELECT throws_ok(format($$ INSERT INTO public.announcement_reactions(announcement, "user", emoji) VALUES (%L, %L, '👍') $$,
  :'ann', tests.get_supabase_uid('ac_member2')), '42501', NULL, 'nobody reacts in the name of someone else');

SELECT tests.authenticate_as('ac_member2');
INSERT INTO public.announcement_reactions(announcement, emoji) VALUES (:'ann', '👍');
UPDATE public.announcement_reactions SET emoji = '😂' WHERE "user" = tests.get_supabase_uid('ac_member');
DELETE FROM public.announcement_reactions WHERE "user" = tests.get_supabase_uid('ac_member');
SELECT is((SELECT array_agg(emoji ORDER BY emoji) FROM public.announcement_reactions WHERE announcement = :'ann'::uuid),
  (SELECT array_agg(x ORDER BY x) FROM unnest(ARRAY['👍', '💪']) x), 'members see all reactions but change only their own');

SELECT tests.authenticate_as('ac_outsider');
SELECT throws_ok(format($$ INSERT INTO public.announcement_reactions(announcement, emoji) VALUES (%L, '👍') $$, :'ann'),
  '42501', NULL, 'someone outside the groups cannot react');
SELECT is((SELECT count(*)::int FROM public.announcement_reactions), 0, 'and sees no reactions');

SELECT tests.authenticate_as('ac_member');
DELETE FROM public.announcement_reactions WHERE announcement = :'ann'::uuid AND "user" = tests.get_supabase_uid('ac_member');
SELECT is((SELECT count(*)::int FROM public.announcement_reactions WHERE announcement = :'ann'::uuid), 1,
  'a member removes their own reaction');

-- ---------------------------------------------------------------------------
-- B) Comments and replies
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('ac_outsider');
SELECT throws_ok(format($$ INSERT INTO public.announcement_comments(announcement, comment) VALUES (%L, 'Hallo') $$, :'ann'),
  '42501', NULL, 'someone outside the groups cannot comment');

SELECT tests.authenticate_as('ac_member');
INSERT INTO public.announcement_comments(announcement, comment) VALUES (:'ann', 'Fährt jemand mit dem Auto?') RETURNING id AS c_member \gset
SELECT throws_ok(format($$ INSERT INTO public.announcement_comments(announcement, comment) VALUES (%L, '   ') $$, :'ann'),
  '23514', NULL, 'an empty comment is refused');
SELECT throws_ok(format($$ INSERT INTO public.announcement_comments(announcement, "user", comment) VALUES (%L, %L, 'Fake') $$,
  :'ann', tests.get_supabase_uid('ac_member2')), '42501', NULL, 'nobody comments in the name of someone else');

SELECT tests.authenticate_as('ac_member2');
INSERT INTO public.announcement_comments(announcement, comment, reply_to) VALUES (:'ann', 'Ich bin dabei', :'c_member') RETURNING id AS c_reply \gset
SELECT throws_ok(format($$ INSERT INTO public.announcement_comments(announcement, comment, reply_to) VALUES (%L, 'Tiefer', %L) $$, :'ann', :'c_reply'),
  '23514', NULL, 'there is only one reply level');
SELECT throws_ok(format($$ INSERT INTO public.announcement_comments(announcement, comment, reply_to) VALUES (%L, 'Falsch', %L) $$, :'ann2', :'c_member'),
  '23514', NULL, 'a reply stays in the same announcement');

SELECT tests.authenticate_as('ac_author');
INSERT INTO public.announcement_comments(announcement, comment) VALUES (:'ann', 'Zug fährt 8:30') RETURNING id AS c_author \gset
SELECT tests.authenticate_as('ac_member');
INSERT INTO public.announcement_comments(announcement, comment, reply_to) VALUES (:'ann', 'Danke!', :'c_author') RETURNING id AS c_reply_author \gset

SELECT is((SELECT comment_count FROM public.announcements_user_view WHERE id = :'ann'::uuid), 4,
  'the view counts comments including replies');

-- ---------------------------------------------------------------------------
-- C) Who gets the push
-- ---------------------------------------------------------------------------
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
CREATE TEMP TABLE pushed AS
SELECT n.data->>'comment' AS comment, n."user"::text AS u, n.title, n.data->>'url' AS url
FROM notifications.notifications n WHERE n.topic = 'announcement.comment.created';

SELECT is((SELECT array_agg(u) FROM pushed WHERE comment = :'c_member'),
  ARRAY[tests.get_supabase_uid('ac_author')::text], 'a comment pushes the author');
SELECT is((SELECT array_agg(u ORDER BY u) FROM pushed WHERE comment = :'c_reply'),
  (SELECT array_agg(x ORDER BY x) FROM unnest(ARRAY[tests.get_supabase_uid('ac_author')::text, tests.get_supabase_uid('ac_member')::text]) x),
  'a reply pushes the author and the person it answers, not the writer');
SELECT is((SELECT count(*)::int FROM pushed WHERE comment = :'c_author'), 0, 'the author commenting pushes nobody');
SELECT is((SELECT array_agg(u) FROM pushed WHERE comment = :'c_reply_author'),
  ARRAY[tests.get_supabase_uid('ac_author')::text], 'answering the author pushes them once');
SELECT is((SELECT url FROM pushed WHERE comment = :'c_member'), '/announcements/' || :'ann', 'the push opens the announcement');
SELECT is((SELECT title FROM pushed WHERE comment = :'c_member'),
  (SELECT coalesce(nullif("displayName", ''), name) || ' kommentierte: Spieltag' FROM public."user" WHERE id = tests.get_supabase_uid('ac_member')),
  'the push names the writer and the announcement');

-- ---------------------------------------------------------------------------
-- D) Deleting comments
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('ac_member2');
DELETE FROM public.announcement_comments WHERE id = :'c_member'::uuid;
SELECT is((SELECT count(*)::int FROM public.announcement_comments WHERE id = :'c_member'::uuid), 1,
  'another member cannot delete a comment');
DELETE FROM public.announcement_comments WHERE id = :'c_reply'::uuid;
SELECT is((SELECT count(*)::int FROM public.announcement_comments WHERE id = :'c_reply'::uuid), 0,
  'the writer deletes their own comment');

SELECT tests.authenticate_as('ac_admin');
DELETE FROM public.announcement_comments WHERE id = :'c_reply_author'::uuid;
SELECT is((SELECT count(*)::int FROM public.announcement_comments WHERE id = :'c_reply_author'::uuid), 0,
  'a group admin deletes any comment');

SELECT tests.authenticate_as('ac_author');
DELETE FROM public.announcement_comments WHERE id = :'c_member'::uuid;
SELECT is((SELECT count(*)::int FROM public.announcement_comments WHERE id = :'c_member'::uuid), 0,
  'the author deletes any comment');

-- ---------------------------------------------------------------------------
-- E) Switching comments off
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('ac_member');
UPDATE public.announcements SET comments_enabled = false WHERE id = :'ann'::uuid;
SELECT is((SELECT comments_enabled FROM public.announcements_user_view WHERE id = :'ann'::uuid), true,
  'a member cannot switch comments off');

SELECT tests.authenticate_as('ac_author');
UPDATE public.announcements SET comments_enabled = false WHERE id = :'ann'::uuid;
SELECT tests.authenticate_as('ac_member');
SELECT throws_ok(format($$ INSERT INTO public.announcement_comments(announcement, comment) VALUES (%L, 'Noch was') $$, :'ann'),
  '42501', NULL, 'with comments off nobody can comment');

SELECT * FROM finish();
ROLLBACK;
