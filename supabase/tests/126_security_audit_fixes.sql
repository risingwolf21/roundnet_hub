-- Security audit 2026-12-02 (20261202090000_security_audit_fixes.sql): storage policies,
-- who may read public."user", trainer sign-up permission, waiting list order, search_path.
BEGIN;
SET LOCAL TIME ZONE 'UTC';

SELECT plan(23);

-- ---------------------------------------------------------------------------
-- Fixtures (postgres, no JWT)
-- ---------------------------------------------------------------------------
RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@sa-test.local')
FROM unnest(ARRAY['sa_member','sa_member2','sa_stranger','sa_requester','sa_trial','sa_trainer','sa_drinks','sa_outsider']) n;

CREATE FUNCTION pg_temp.u(text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT tests.get_supabase_uid($1) $$;
CREATE FUNCTION pg_temp.rows(q text) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int; BEGIN EXECUTE q; GET DIAGNOSTICS n = ROW_COUNT; RETURN n; END $$;

INSERT INTO public.event_group(id, name, visible, is_public, need_request_to_join) VALUES
  ('a2000000-0000-0000-0000-000000000001', 'SA G', true, true, true),
  ('a2000000-0000-0000-0000-000000000002', 'SA H', true, true, true);

INSERT INTO public.group_user_mapping("user", "group", role)
SELECT pg_temp.u(x.u), x.g::uuid, x.r::public."GroupRole" FROM (VALUES
  ('sa_member',    'a2000000-0000-0000-0000-000000000001', 'user'),
  ('sa_member2',   'a2000000-0000-0000-0000-000000000001', 'user'),
  ('sa_trainer',   'a2000000-0000-0000-0000-000000000001', 'user'),
  ('sa_requester', 'a2000000-0000-0000-0000-000000000001', 'joinRequested'),
  ('sa_trial',     'a2000000-0000-0000-0000-000000000001', 'trial'),
  ('sa_outsider',  'a2000000-0000-0000-0000-000000000002', 'user')
) x(u, g, r);

INSERT INTO public.permissions(name) VALUES ('event.signup.trainer'), ('drinks.edit') ON CONFLICT DO NOTHING;
INSERT INTO public.user_direct_grants("user", kind, key) VALUES
  (pg_temp.u('sa_trainer'), 'perm', 'event.signup.trainer'),
  (pg_temp.u('sa_drinks'),  'perm', 'drinks.edit');

INSERT INTO public.events(id, "key", title, description, recurrence, "startingDateTime", "endDateTime", "group") VALUES
  ('e2000000-0000-0000-0000-000000000001', 'sa-e1', 'SA E1', '', 'None', now() + interval '1 day', now() + interval '1 day 2 hours', 'a2000000-0000-0000-0000-000000000001');

INSERT INTO public.challenge(id, name, "group", max_points_per_day, max_points_per_week, automated) VALUES
  ('c2000000-0000-0000-0000-000000000001', 'SA C1', 'a2000000-0000-0000-0000-000000000001', 2, 3, false);

INSERT INTO storage.buckets (id, name, public) VALUES ('user', 'user', true), ('drink', 'drink', true), ('challenge', 'challenge', true)
ON CONFLICT (id) DO NOTHING;

-- ===========================================================================
-- 1. public."user": strangers no longer get the user list (7)
-- ===========================================================================
SELECT tests.authenticate_as('sa_stranger');
SELECT is((SELECT count(*)::int FROM public."user" WHERE id = auth.uid()), 1, 'user: a stranger sees their own row');
SELECT is((SELECT count(*)::int FROM public."user" WHERE id <> auth.uid()), 0, 'user: a stranger (signed up, no group) sees nobody else');

SELECT tests.authenticate_as('sa_requester');
SELECT is((SELECT count(*)::int FROM public."user" WHERE id <> auth.uid()), 0, 'user: a pending join request does not open the user list');

SELECT tests.authenticate_as('sa_trial');
SELECT is((SELECT count(*)::int FROM public."user" WHERE id = pg_temp.u('sa_member')), 1, 'user: a trial sees the people of their group');
SELECT is((SELECT count(*)::int FROM public."user" WHERE id = pg_temp.u('sa_outsider')), 0, 'user: a trial does not see people outside their groups');

SELECT tests.authenticate_as('sa_member');
SELECT is((SELECT count(*)::int FROM public."user" WHERE id = pg_temp.u('sa_outsider')), 1, 'user: a member still sees everyone');

SELECT tests.authenticate_as('sa_drinks');
SELECT is((SELECT count(*)::int FROM public."user" WHERE id = pg_temp.u('sa_outsider')), 1, 'user: someone with a direct grant (e.g. drinks admin) sees everyone without a group');

-- ===========================================================================
-- 2. Attendance: trainer permission and waiting list order (5)
-- ===========================================================================
SELECT tests.authenticate_as('sa_member');
SELECT throws_ok($$ INSERT INTO public.event_attendance_user_mapping("user", event, state)
                    VALUES (auth.uid(), 'e2000000-0000-0000-0000-000000000001', 'AttendingAsTrainer') $$,
  '42501', 'forbidden: missing permission event.signup.trainer', 'attendance: no trainer sign-up without event.signup.trainer');
SELECT lives_ok($$ INSERT INTO public.event_attendance_user_mapping("user", event, state)
                   VALUES (auth.uid(), 'e2000000-0000-0000-0000-000000000001', 'Attending') $$,
  'attendance: a member can still attend');
SELECT throws_ok($$ UPDATE public.event_attendance_user_mapping SET state = 'AttendingAsTrainer'
                    WHERE "user" = auth.uid() AND event = 'e2000000-0000-0000-0000-000000000001' $$,
  '42501', 'forbidden: missing permission event.signup.trainer', 'attendance: no switch to trainer without event.signup.trainer');

UPDATE public.event_attendance_user_mapping SET "lastUpdate" = '2000-01-01'
WHERE "user" = auth.uid() AND event = 'e2000000-0000-0000-0000-000000000001';
SELECT isnt((SELECT "lastUpdate" FROM public.event_attendance_user_mapping
             WHERE "user" = auth.uid() AND event = 'e2000000-0000-0000-0000-000000000001'),
  '2000-01-01'::timestamptz, 'attendance: lastUpdate (waiting list position) cannot be backdated');

SELECT tests.authenticate_as('sa_trainer');
SELECT lives_ok($$ INSERT INTO public.event_attendance_user_mapping("user", event, state)
                   VALUES (auth.uid(), 'e2000000-0000-0000-0000-000000000001', 'AttendingAsTrainer') $$,
  'attendance: event.signup.trainer may sign up as trainer');

-- ===========================================================================
-- 3. Storage (10)
-- ===========================================================================
SELECT tests.clear_authentication();
SELECT throws_ok(format($$ INSERT INTO storage.objects(bucket_id, name) VALUES ('user', %L) $$, pg_temp.u('sa_member') || '/evil.jpg'),
  '42501', NULL, 'storage: anon cannot upload');

SELECT tests.authenticate_as('sa_member');
SELECT lives_ok(format($$ INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES ('user', %L, auth.uid()::text) $$, pg_temp.u('sa_member') || '/me.jpg'),
  'storage: a user can upload into their own avatar folder');
SELECT throws_ok(format($$ INSERT INTO storage.objects(bucket_id, name) VALUES ('user', %L) $$, pg_temp.u('sa_member2') || '/evil.jpg'),
  '42501', NULL, 'storage: a user cannot upload into another user''s folder');
SELECT throws_ok($$ INSERT INTO storage.objects(bucket_id, name) VALUES ('drink', 'avatars/evil.jpg') $$,
  '42501', NULL, 'storage: drink images need drinks.edit');
SELECT lives_ok($$ INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES ('challenge', 'c2000000-0000-0000-0000-000000000001/proof.jpg', auth.uid()::text) $$,
  'storage: a member can upload a challenge image');

SELECT tests.authenticate_as('sa_member2');
SELECT is(pg_temp.rows(format($$ UPDATE storage.objects SET name = %L WHERE bucket_id = 'user' AND name = %L $$,
                              pg_temp.u('sa_member') || '/x.jpg', pg_temp.u('sa_member') || '/me.jpg')),
  0, 'storage: a user cannot overwrite another user''s avatar');
SELECT is(pg_temp.rows($$ UPDATE storage.objects SET metadata = '{}' WHERE bucket_id = 'challenge' AND name = 'c2000000-0000-0000-0000-000000000001/proof.jpg' $$),
  0, 'storage: a member cannot overwrite someone else''s challenge image');

SELECT tests.authenticate_as('sa_outsider');
SELECT throws_ok($$ INSERT INTO storage.objects(bucket_id, name) VALUES ('challenge', 'c2000000-0000-0000-0000-000000000001/evil.jpg') $$,
  '42501', NULL, 'storage: only members of the challenge''s group can upload');

SELECT tests.authenticate_as('sa_drinks');
SELECT lives_ok($$ INSERT INTO storage.objects(bucket_id, name, owner_id) VALUES ('drink', 'avatars/sa.jpg', auth.uid()::text) $$,
  'storage: drinks.edit can upload drink images');

RESET ROLE;
SELECT is((SELECT count(*)::int FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND 'public' = ANY(roles)),
  0, 'storage: no policy is open to every role');

-- ===========================================================================
-- 4. search_path (1)
-- ===========================================================================
SELECT ok((SELECT 'search_path=""' = ANY(proconfig) FROM pg_proc WHERE oid = 'games.merge_guest_player(uuid, uuid)'::regprocedure),
  'merge_guest_player has a fixed search_path');

SELECT * FROM finish();
ROLLBACK;
