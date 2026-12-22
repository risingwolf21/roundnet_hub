-- 20261222120000_group_access: event_group.access (open / request / hidden) decides who sees a group and how they get
-- in, for main groups and subgroups.
BEGIN;
SELECT plan(19);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@group-access.test')
FROM unnest(ARRAY['ga_out','ga_parent','ga_trial','ga_member','ga_gadmin','ga_padmin']) n;

\set main_open '00000000-0000-0000-0000-0000000156a1'
INSERT INTO public.event_group(id, name, access, parent_group) VALUES
  (:'main_open', 'GA main open', 'open', NULL),
  ('00000000-0000-0000-0000-0000000156a2', 'GA main request', 'request', NULL),
  ('00000000-0000-0000-0000-0000000156a3', 'GA main hidden', 'hidden', NULL),
  ('00000000-0000-0000-0000-0000000156b1', 'GA sub open', 'open', :'main_open'),
  ('00000000-0000-0000-0000-0000000156b2', 'GA sub request', 'request', :'main_open'),
  ('00000000-0000-0000-0000-0000000156b3', 'GA sub hidden', 'hidden', :'main_open');

INSERT INTO public.group_user_mapping("user", "group", role) VALUES
  (tests.get_supabase_uid('ga_parent'), :'main_open', 'user'),
  (tests.get_supabase_uid('ga_trial'), :'main_open', 'trial'),
  (tests.get_supabase_uid('ga_member'), '00000000-0000-0000-0000-0000000156a3', 'user'),
  (tests.get_supabase_uid('ga_member'), '00000000-0000-0000-0000-0000000156b3', 'user'),
  (tests.get_supabase_uid('ga_gadmin'), '00000000-0000-0000-0000-0000000156a3', 'admin');
INSERT INTO public.user_direct_grants("user", kind, key) VALUES (tests.get_supabase_uid('ga_padmin'), 'perm', 'supabase.admin');

-- Groups the user sees in the list.
CREATE FUNCTION pg_temp.sees() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(substr(name, 4), ', ' ORDER BY name) FROM public.event_groups_view WHERE name LIKE 'GA %';
$$;
-- Of all six groups, the ones the user can add themselves to with this role (every attempt is undone).
CREATE FUNCTION pg_temp.can_add_self(p_role public."GroupRole") RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  r record;
  v_ok text[] := '{}';
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('main open', '00000000-0000-0000-0000-0000000156a1'), ('main request', '00000000-0000-0000-0000-0000000156a2'),
    ('main hidden', '00000000-0000-0000-0000-0000000156a3'), ('sub open', '00000000-0000-0000-0000-0000000156b1'),
    ('sub request', '00000000-0000-0000-0000-0000000156b2'), ('sub hidden', '00000000-0000-0000-0000-0000000156b3')) x(name, id)
  LOOP
    BEGIN
      INSERT INTO public.group_user_mapping("user", "group", role) VALUES (auth.uid(), r.id::uuid, p_role);
      RAISE EXCEPTION 'undo' USING ERRCODE = 'P0099';
    EXCEPTION
      WHEN SQLSTATE 'P0099' THEN v_ok := v_ok || r.name;
      WHEN insufficient_privilege OR unique_violation THEN NULL;
    END;
  END LOOP;
  RETURN array_to_string(v_ok, ', ');
END $$;

SELECT tests.authenticate_as('ga_out');
SELECT is(pg_temp.sees(), 'main open, main request', 'outsider: sees the main groups that are not hidden');
SELECT is(pg_temp.can_add_self('user'), 'main open', 'outsider: joins only the open main group');
SELECT is(pg_temp.can_add_self('joinRequested'), 'main request', 'outsider: requests only where a request is needed');
SELECT is(pg_temp.can_add_self('admin'), '', 'outsider: never becomes admin');
SELECT is(pg_temp.can_add_self('trial'), '', 'outsider: never becomes trial member');

SELECT tests.authenticate_as('ga_parent');
SELECT is(pg_temp.sees(), 'main open, main request, sub open, sub request', 'parent member: also sees the subgroups that are not hidden');
SELECT is(pg_temp.can_add_self('user'), 'sub open', 'parent member: joins the open subgroup');
SELECT is(pg_temp.can_add_self('joinRequested'), 'main request, sub request', 'parent member: requests the subgroup that needs it');

SELECT tests.authenticate_as('ga_trial');
SELECT is(pg_temp.sees(), 'main open, main request', 'trial member of the parent: sees no subgroups');
SELECT is(pg_temp.can_add_self('user'), '', 'trial member of the parent: joins no subgroup');
SELECT is(pg_temp.can_add_self('joinRequested'), 'main request', 'trial member of the parent: requests no subgroup');

SELECT tests.authenticate_as('ga_member');
SELECT is(pg_temp.sees(), 'main hidden, main open, main request, sub hidden', 'member: sees their own hidden groups');

SELECT tests.authenticate_as('ga_padmin');
SELECT is(pg_temp.sees(), 'main hidden, main open, main request, sub hidden, sub open, sub request', 'platform admin: sees every group');
SELECT is(pg_temp.can_add_self('joinRequested'), 'main request, sub request', 'platform admin: no request to a hidden group');

-- Every group admin may change the setting and add people to a hidden group.
SELECT tests.authenticate_as('ga_gadmin');
SELECT lives_ok(
  format($$ INSERT INTO public.group_user_mapping("user", "group", role) VALUES (%L, '00000000-0000-0000-0000-0000000156a3', 'user') $$, tests.get_supabase_uid('ga_out')),
  'group admin: adds someone to the hidden group'
);
UPDATE public.event_group SET access = 'open' WHERE id = '00000000-0000-0000-0000-0000000156a3';
SELECT tests.authenticate_as('ga_parent');
SELECT ok(pg_temp.sees() LIKE '%main hidden%', 'group admin: can open the hidden group for everyone');

-- Creating a group with a setting; without one a group needs a request.
SELECT tests.authenticate_as('ga_padmin');
SELECT is(
  (public.create_group_with_user('GA created', 'x', '#000000', 'hidden', tests.get_supabase_uid('ga_padmin'), 'admin')).access::text,
  'hidden', 'create_group_with_user stores the setting'
);
SELECT col_default_is('public', 'event_group', 'access', 'request', 'a new group needs a request by default');
SELECT hasnt_column('public', 'event_group', 'visible', 'the old fields are gone');

SELECT * FROM finish();
ROLLBACK;
