-- Announcements (20261203140000_announcements): who may post where, one push per person, who sees an
-- announcement, read status for the author and group admins, editing and deleting.
BEGIN;
SELECT plan(20);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@announcements.test')
FROM unnest(ARRAY['an_poster','an_member_a','an_member_ab','an_admin_b','an_plain','an_outsider','an_superadmin']) n;

\set ga '00000000-0000-0000-0000-0000000a0001'
\set gb '00000000-0000-0000-0000-0000000a0002'
\set gc '00000000-0000-0000-0000-0000000a0003'
\set gd '00000000-0000-0000-0000-0000000a0004'

INSERT INTO public.event_group(id, name, visible, is_public) VALUES
  (:'ga', 'Ann A', true, true), (:'gb', 'Ann B', true, true), (:'gc', 'Ann C (feature off)', true, true), (:'gd', 'Ann D', true, true);

INSERT INTO public.features(name) VALUES ('announcements') ON CONFLICT DO NOTHING;
INSERT INTO public.group_features("group", feature) VALUES
  (:'ga', 'announcements'), (:'gb', 'announcements'), (:'gd', 'announcements')
ON CONFLICT DO NOTHING;
DELETE FROM public.group_features WHERE "group" = :'gc' AND feature = 'announcements';

INSERT INTO public.group_user_mapping("user", "group", role) VALUES
  (tests.get_supabase_uid('an_poster'), :'ga', 'user'),
  (tests.get_supabase_uid('an_poster'), :'gb', 'user'),
  (tests.get_supabase_uid('an_poster'), :'gc', 'user'),
  (tests.get_supabase_uid('an_member_a'), :'ga', 'user'),
  (tests.get_supabase_uid('an_member_ab'), :'ga', 'user'),
  (tests.get_supabase_uid('an_member_ab'), :'gb', 'user'),
  (tests.get_supabase_uid('an_admin_b'), :'gb', 'admin'),
  (tests.get_supabase_uid('an_plain'), :'ga', 'user');

INSERT INTO public.user_direct_grants("user", kind, key) VALUES
  (tests.get_supabase_uid('an_poster'), 'perm', 'announcements.create'),
  (tests.get_supabase_uid('an_superadmin'), 'perm', 'supabase.admin');

-- ---------------------------------------------------------------------------
-- A) Posting
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('an_poster');
SELECT public.create_announcement('Spieltag in Mannheim', 'Treffpunkt 8:15 Uhr am Hauptbahnhof.', ARRAY[:'ga', :'gb']::uuid[]) AS ann \gset

SELECT throws_ok(format($$ SELECT public.create_announcement('X', '', ARRAY[%L]::uuid[]) $$, :'gc'),
  '42501', NULL, 'nobody can post to a group without the announcements feature');
SELECT throws_ok(format($$ SELECT public.create_announcement('X', '', ARRAY[%L]::uuid[]) $$, :'gd'),
  '42501', NULL, 'a holder of the right cannot post to a group they are not in');
SELECT throws_ok($$ SELECT public.create_announcement('X', '', '{}'::uuid[]) $$,
  '22023', NULL, 'an announcement needs a group');
SELECT throws_ok($$ INSERT INTO public.announcements(title) VALUES ('direct') $$,
  '42501', NULL, 'announcements are created only through create_announcement');

SELECT tests.authenticate_as('an_plain');
SELECT throws_ok(format($$ SELECT public.create_announcement('X', '', ARRAY[%L]::uuid[]) $$, :'ga'),
  '42501', NULL, 'a member without announcements.create cannot post');

SELECT tests.authenticate_as('an_superadmin');
SELECT lives_ok(format($$ SELECT public.create_announcement('Admin', '', ARRAY[%L]::uuid[]) $$, :'gd'),
  'supabase.admin posts to any group');

-- ---------------------------------------------------------------------------
-- B) One push per person
-- ---------------------------------------------------------------------------
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT is(
  (SELECT array_agg(u ORDER BY u) FROM (
     SELECT n."user"::text AS u FROM notifications.notifications n
     WHERE n.topic = 'announcement.created' AND n.source_id = :'ann'::uuid) x),
  (SELECT array_agg(tests.get_supabase_uid(x)::text ORDER BY tests.get_supabase_uid(x)::text)
   FROM unnest(ARRAY['an_member_a','an_member_ab','an_admin_b','an_plain']) x),
  'every member of both groups gets the push once, the author none');
SELECT is((SELECT data->>'url' FROM notifications.notifications
           WHERE topic = 'announcement.created' AND source_id = :'ann'::uuid LIMIT 1),
  '/announcements/' || :'ann', 'the push opens the announcement');

-- ---------------------------------------------------------------------------
-- C) Who sees it
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('an_member_a');
SELECT is((SELECT count(*)::int FROM public.announcements_user_view WHERE id = :'ann'::uuid AND is_new AND NOT can_manage), 1,
  'a member sees it as new and cannot manage it');

SELECT tests.authenticate_as('an_outsider');
SELECT is((SELECT count(*)::int FROM public.announcements_user_view), 0, 'people outside the groups see nothing');

-- ---------------------------------------------------------------------------
-- D) Read status
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('an_member_a');
SELECT public.mark_announcement_read(:'ann'::uuid);
SELECT is((SELECT is_new FROM public.announcements_user_view WHERE id = :'ann'::uuid), false, 'opening it marks it read');
SELECT throws_ok(format($$ SELECT * FROM public.announcement_read_status(%L) $$, :'ann'),
  '42501', NULL, 'a member cannot see who has read it');
SELECT is((SELECT count(*)::int FROM public.announcement_reads WHERE announcement = :'ann'::uuid), 1,
  'a member sees only their own read');

SELECT tests.authenticate_as('an_admin_b');
SELECT is((SELECT count(*)::int FROM public.announcement_read_status(:'ann'::uuid)), 4,
  'a group admin sees every member except the author');
SELECT is((SELECT array_agg(display_name ORDER BY display_name) FROM public.announcement_read_status(:'ann'::uuid) WHERE read_at IS NOT NULL),
  (SELECT array_agg(coalesce(nullif("displayName", ''), name)) FROM public."user" WHERE id = tests.get_supabase_uid('an_member_a')),
  'and who has read it');

-- ---------------------------------------------------------------------------
-- E) Editing and deleting
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('an_member_a');
UPDATE public.announcements SET title = 'Hacked' WHERE id = :'ann'::uuid;
DELETE FROM public.announcements WHERE id = :'ann'::uuid;
SELECT is((SELECT title FROM public.announcements WHERE id = :'ann'::uuid), 'Spieltag in Mannheim',
  'a member can neither edit nor delete it');

SELECT tests.authenticate_as('an_admin_b');
UPDATE public.announcements SET title = 'Spieltag in Mannheim (neu)' WHERE id = :'ann'::uuid;
SELECT ok((SELECT edited_at IS NOT NULL FROM public.announcements WHERE id = :'ann'::uuid),
  'an admin of one of its groups edits it, which marks it edited');
SELECT throws_ok(format($$ UPDATE public.announcements SET author = NULL WHERE id = %L $$, :'ann'),
  '42501', NULL, 'the author cannot be changed');

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT is((SELECT count(*)::int FROM notifications.notifications WHERE topic = 'announcement.created' AND source_id = :'ann'::uuid), 4,
  'editing sends no second push');

SELECT tests.authenticate_as('an_poster');
DELETE FROM public.announcements WHERE id = :'ann'::uuid;
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT is((SELECT count(*)::int FROM public.announcement_groups WHERE announcement = :'ann'::uuid), 0,
  'the author deletes it, with its groups');

SELECT * FROM finish();
ROLLBACK;
