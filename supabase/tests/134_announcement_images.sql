-- Announcement images (20261203150000_announcement_images): image rows created with the announcement,
-- who sees and manages them, at most 4 in the announcement's own folder, the private storage bucket
-- and the list of orphaned files for the nightly cleanup.
BEGIN;
SELECT plan(21);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@announcement-images.test')
FROM unnest(ARRAY['ai_poster','ai_member','ai_admin','ai_outsider']) n;

\set ga '00000000-0000-0000-0000-0000000b0001'
\set ann '00000000-0000-0000-0000-0000000b1001'
\set other '00000000-0000-0000-0000-0000000b1002'

INSERT INTO public.event_group(id, name, visible, is_public) VALUES (:'ga', 'Img A', true, true);
INSERT INTO public.features(name) VALUES ('announcements') ON CONFLICT DO NOTHING;
INSERT INTO public.group_features("group", feature) VALUES (:'ga', 'announcements') ON CONFLICT DO NOTHING;
INSERT INTO public.group_user_mapping("user", "group", role) VALUES
  (tests.get_supabase_uid('ai_poster'), :'ga', 'user'),
  (tests.get_supabase_uid('ai_member'), :'ga', 'user'),
  (tests.get_supabase_uid('ai_admin'), :'ga', 'admin');
INSERT INTO public.user_direct_grants("user", kind, key) VALUES
  (tests.get_supabase_uid('ai_poster'), 'perm', 'announcements.create');

-- ---------------------------------------------------------------------------
-- A) Creating with images
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('ai_poster');
SELECT throws_ok(format($$ SELECT public.create_announcement('X', '', ARRAY[%L]::uuid[], NULL, NULL, %L,
                           ARRAY[%L, %L, %L, %L, %L]) $$, :'ga', :'other',
                        :'other' || '/1.jpg', :'other' || '/2.jpg', :'other' || '/3.jpg', :'other' || '/4.jpg', :'other' || '/5.jpg'),
  '22023', NULL, 'an announcement has at most 4 images');
SELECT throws_ok(format($$ SELECT public.create_announcement('X', '', ARRAY[%L]::uuid[], NULL, NULL, %L, ARRAY[%L]) $$,
                        :'ga', :'other', :'ann' || '/1.jpg'),
  '22023', NULL, 'image paths must lie in the new announcement''s folder');
SELECT throws_ok(format($$ SELECT public.create_announcement('X', '', ARRAY[%L]::uuid[], NULL, NULL, %L, ARRAY[%L]) $$,
                        :'ga', :'other', :'other' || '/a/../1.jpg'),
  '22023', NULL, 'image paths are one level deep');

SELECT is(public.create_announcement('Mit Bildern', '', ARRAY[:'ga']::uuid[], NULL, NULL, :'ann',
                                     ARRAY[:'ann' || '/b.jpg', :'ann' || '/a.jpg']),
  :'ann'::uuid, 'create_announcement uses the id the app chose');
SELECT is((SELECT array_agg(path ORDER BY position) FROM public.announcement_images WHERE announcement = :'ann'::uuid),
  ARRAY[:'ann' || '/b.jpg', :'ann' || '/a.jpg'], 'the images are stored in the given order');

-- ---------------------------------------------------------------------------
-- B) Who sees them
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('ai_member');
SELECT is((SELECT count(*)::int FROM public.announcement_images WHERE announcement = :'ann'::uuid), 2,
  'members of its groups see its images');

SELECT tests.authenticate_as('ai_outsider');
SELECT is((SELECT count(*)::int FROM public.announcement_images), 0, 'people outside the groups see none');

-- ---------------------------------------------------------------------------
-- C) Who manages them
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('ai_member');
SELECT throws_ok(format($$ INSERT INTO public.announcement_images(announcement, path, position) VALUES (%L, %L, 2) $$,
                        :'ann', :'ann' || '/m.jpg'),
  '42501', NULL, 'a member cannot add images');
DELETE FROM public.announcement_images WHERE announcement = :'ann'::uuid;
SELECT is((SELECT count(*)::int FROM public.announcement_images WHERE announcement = :'ann'::uuid), 2,
  'a member cannot remove images');

SELECT tests.authenticate_as('ai_admin');
SELECT lives_ok(format($$ INSERT INTO public.announcement_images(announcement, path, position) VALUES (%L, %L, 2) $$,
                       :'ann', :'ann' || '/c.jpg'),
  'an admin of its group adds an image');
SELECT throws_ok(format($$ INSERT INTO public.announcement_images(announcement, path, position) VALUES (%L, %L, 2) $$,
                        :'ann', :'ann' || '/d.jpg'),
  '23505', NULL, 'each position holds one image');
SELECT throws_ok(format($$ INSERT INTO public.announcement_images(announcement, path, position) VALUES (%L, %L, 4) $$,
                        :'ann', :'ann' || '/d.jpg'),
  '23514', NULL, 'there are only positions 0 to 3');
SELECT throws_ok(format($$ INSERT INTO public.announcement_images(announcement, path, position) VALUES (%L, %L, 3) $$,
                        :'ann', :'other' || '/d.jpg'),
  '23514', NULL, 'an image row cannot point into another announcement''s folder');
DELETE FROM public.announcement_images WHERE announcement = :'ann'::uuid AND position = 2;
SELECT is((SELECT count(*)::int FROM public.announcement_images WHERE announcement = :'ann'::uuid), 2,
  'an admin of its group removes an image');

-- ---------------------------------------------------------------------------
-- D) Storage
-- ---------------------------------------------------------------------------
SELECT tests.authenticate_as('ai_poster');
SELECT lives_ok(format($$ INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES ('announcement', %L, auth.uid()::text) $$,
                       :'ann' || '/b.jpg'),
  'storage: a holder of announcements.create uploads into an announcement folder');
SELECT lives_ok(format($$ INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES ('announcement', %L, auth.uid()::text) $$,
                       :'other' || '/draft.jpg'),
  'storage: and before the announcement exists');
SELECT throws_ok($$ INSERT INTO storage.objects(bucket_id, name) VALUES ('announcement', 'not-a-uuid/x.jpg') $$,
  '42501', NULL, 'storage: only into a folder named like an announcement id');

SELECT tests.authenticate_as('ai_member');
SELECT throws_ok(format($$ INSERT INTO storage.objects(bucket_id, name) VALUES ('announcement', %L) $$, :'ann' || '/evil.jpg'),
  '42501', NULL, 'storage: members without the right cannot upload');
SELECT is((SELECT array_agg(name) FROM storage.objects WHERE bucket_id = 'announcement'), ARRAY[:'ann' || '/b.jpg'],
  'storage: members see the files of their announcements, not someone''s drafts');

SELECT tests.authenticate_as('ai_outsider');
SELECT is((SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'announcement'), 0,
  'storage: outsiders see no announcement files');

-- ---------------------------------------------------------------------------
-- E) Orphans for the nightly cleanup: older than a day and named by no image row
-- ---------------------------------------------------------------------------
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
UPDATE storage.objects SET created_at = now() - interval '2 days' WHERE bucket_id = 'announcement';
SELECT is((SELECT array_agg(x) FROM public.announcement_orphan_images() x), ARRAY[:'other' || '/draft.jpg'],
  'the cleanup lists only files no announcement uses');

SELECT * FROM finish();
ROLLBACK;
