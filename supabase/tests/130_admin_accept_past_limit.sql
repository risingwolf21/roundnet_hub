-- An attendee manager accepting a player (20261202150000_admin_accept_past_limit.sql) makes them
-- attend even when the event is full; self sign-ups still go to the waiting list.
BEGIN;
SET LOCAL TIME ZONE 'UTC';

SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@aa-test.local')
FROM unnest(ARRAY['aa_first','aa_waiter','aa_late','aa_self','aa_mgr','aa_trial1','aa_trial2']) n;

CREATE FUNCTION pg_temp.u(text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT tests.get_supabase_uid($1) $$;
CREATE FUNCTION pg_temp.answer(who text, target text, s public."EventAttendance") RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM tests.authenticate_as(who);
  RETURN (SELECT state::text FROM public.update_attendance('e3000000-0000-0000-0000-000000000001', pg_temp.u(target), s) LIMIT 1);
END $$;

INSERT INTO public.event_group(id, name, visible, is_public) VALUES
  ('a3000000-0000-0000-0000-000000000001', 'AA G', true, true);

INSERT INTO public.group_user_mapping("user", "group", role)
SELECT pg_temp.u(x.u), 'a3000000-0000-0000-0000-000000000001', x.r::public."GroupRole" FROM (VALUES
  ('aa_first', 'user'), ('aa_waiter', 'user'), ('aa_late', 'user'), ('aa_self', 'user'), ('aa_mgr', 'user'),
  ('aa_trial1', 'trial'), ('aa_trial2', 'trial')
) x(u, r);

INSERT INTO public.permissions(name) VALUES ('event.manage.attendees') ON CONFLICT DO NOTHING;
INSERT INTO public.user_direct_grants("user", kind, key) VALUES (pg_temp.u('aa_mgr'), 'perm', 'event.manage.attendees');

INSERT INTO public.events(id, "key", title, description, recurrence, "startingDateTime", "endDateTime", "group",
                          "maxAttendees", max_trial_attendees, trials_open) VALUES
  ('e3000000-0000-0000-0000-000000000001', 'aa-e1', 'AA E1', '', 'None', now() + interval '1 day', now() + interval '1 day 2 hours',
   'a3000000-0000-0000-0000-000000000001', 1, 1, true);

-- Regular pool, limit 1: the first takes the seat, the next one waits.
SELECT is(pg_temp.answer('aa_first', 'aa_first', 'Attending'), 'Attending', 'first player takes the only seat');
SELECT is(pg_temp.answer('aa_waiter', 'aa_waiter', 'Attending'), 'Waiting', 'second player lands on the waiting list');

-- The manager accepts the waiting player: they attend although the event is full.
SELECT is(pg_temp.answer('aa_mgr', 'aa_waiter', 'Attending'), 'Attending', 'manager accepts a waiting player past the limit');

-- A late request accepted by the manager also attends.
SELECT is(pg_temp.answer('aa_late', 'aa_late', 'RequestedAttendance'), 'RequestedAttendance', 'late player requests to attend');
SELECT is(pg_temp.answer('aa_mgr', 'aa_late', 'Attending'), 'Attending', 'manager accepts a late request past the limit');

-- Signing yourself up is still limited, also for the manager.
SELECT is(pg_temp.answer('aa_self', 'aa_self', 'Attending'), 'Waiting', 'self sign-up on a full event still waits');
SELECT is(pg_temp.answer('aa_mgr', 'aa_mgr', 'Attending'), 'Waiting', 'manager signing up themselves still waits');

-- Trial pool, limit 1: the accepted trial player attends as trial.
SELECT pg_temp.answer('aa_trial1', 'aa_trial1', 'Attending');
SELECT pg_temp.answer('aa_trial2', 'aa_trial2', 'Attending');
SELECT is(pg_temp.answer('aa_mgr', 'aa_trial2', 'Attending'), 'AttendingAsTrial', 'manager accepts a waiting trial player past the trial limit');

SELECT * FROM finish();
ROLLBACK;
