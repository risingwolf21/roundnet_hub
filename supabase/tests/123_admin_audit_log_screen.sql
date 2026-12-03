-- Regression tests for 20261129150000_admin_audit_log_screen.sql and 20261129170000_audit_log_names.sql
BEGIN;
SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@audit-screen.local')
FROM unnest(ARRAY['al_auditor', 'al_member', 'al_plain']) n;

CREATE FUNCTION pg_temp.u(text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT tests.get_supabase_uid($1) $$;

INSERT INTO public.user_direct_grants("user", kind, key) VALUES (pg_temp.u('al_auditor'), 'perm', 'admin.audit.view');

\set grp '00000000-0000-0000-0000-0000000012d1'
INSERT INTO public.event_group(id, name, visible, is_public) VALUES (:'grp', 'AuditScreenGrp', true, true);
INSERT INTO public.group_user_mapping("user", "group", role) VALUES (pg_temp.u('al_member'), :'grp', 'user');
INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group")
VALUES ('al-ev','Audit screen','—', now()+interval '1 day', now()+interval '1 day 2 hours', :'grp');
INSERT INTO public.trial_invites("group", token) VALUES (:'grp', 'al-secret-token');

SELECT tests.authenticate_as('al_plain');
SELECT throws_ok($$ SELECT * FROM public.admin_audit_log() $$,
  '42501', 'forbidden', 'users without admin.audit.view cannot read the change log');

SELECT tests.authenticate_as('al_auditor');
SELECT is((SELECT count(*)::int FROM public.admin_audit_log(p_limit => 200)
            WHERE table_name = 'group_user_mapping' AND subject_id = pg_temp.u('al_member')), 1,
  'a membership change names the member as subject');

SELECT is((SELECT count(*)::int FROM public.admin_audit_log(p_limit => 200) WHERE table_name = 'events'), 0,
  'only important changes by default');
SELECT is((SELECT count(*)::int FROM public.admin_audit_log(p_important_only => false, p_limit => 200)
            WHERE table_name = 'events' AND new_data->>'key' = 'al-ev'), 1,
  'everything with p_important_only => false');

SELECT is((SELECT names->>:'grp' FROM public.admin_audit_log(p_limit => 200)
            WHERE table_name = 'group_user_mapping' AND subject_id = pg_temp.u('al_member')), 'AuditScreenGrp',
  'ids are resolved to names');

SELECT is((SELECT count(*)::int FROM public.admin_audit_log(p_person => pg_temp.u('al_member'))), 1,
  'filtering by person returns what concerns them');
SELECT is((SELECT count(*)::int FROM public.admin_audit_log(p_person => pg_temp.u('al_member'), p_person_role => 'actor')), 0,
  'and not what they did when they did nothing');

SELECT is((SELECT count(*)::int FROM public.admin_audit_log(p_important_only => false, p_limit => 200)
            WHERE table_name = 'trial_invites' AND new_data ? 'token'), 0,
  'invite tokens are left out');

SELECT * FROM finish();
ROLLBACK;
