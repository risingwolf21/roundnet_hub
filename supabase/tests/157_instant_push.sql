-- 20261224090000_instant_push: a new push calls the worker at once, people without a device are skipped, and
-- every due job counts as work for the cron job.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(11);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- Record the calls instead of sending HTTP requests (rolled back at the end).
CREATE TEMP TABLE calls(fn text);
CREATE OR REPLACE FUNCTION public.invoke_edge_function(p_function_name text, p_body jsonb DEFAULT '{}'::jsonb, p_timeout_ms integer DEFAULT 5000)
RETURNS bigint LANGUAGE sql AS $$ INSERT INTO pg_temp.calls VALUES (p_function_name); SELECT 1::bigint $$;

-- As if a new transaction had started: no calls yet, and the worker not called.
CREATE FUNCTION pg_temp.new_transaction() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM pg_temp.calls;
  PERFORM set_config('notifications.worker_called', '', true);
END $$;

DELETE FROM notifications.notification_outbox;
DELETE FROM notifications.web_push_subscriptions;
INSERT INTO notifications.web_push_subscriptions (id, "user", endpoint, p256dh, auth, revoked_at) VALUES
  ('00000000-0000-0000-0000-0000000000a1', tests.get_supabase_uid('user_1a'), 'https://push.test/active', 'k', 'a', null),
  ('00000000-0000-0000-0000-0000000000a2', tests.get_supabase_uid('user_1b'), 'https://push.test/revoked', 'k', 'a', now());

-- 1. Nobody with a device: nothing to send.
SELECT pg_temp.new_transaction();
SELECT is(
  notifications.notify_users(ARRAY[tests.get_supabase_uid('user_1b')], 'event.updated', NULL, 'nobody', 'b', '{}', NULL, NULL),
  1, 'a person without a device is still notified in the app');
SELECT is((SELECT count(*)::int FROM pg_temp.calls), 0, 'the worker is not called when no device gets the push');

-- 2. One of two people has a device.
SELECT notifications.notify_users(
  ARRAY[tests.get_supabase_uid('user_1a'), tests.get_supabase_uid('user_1b')],
  'event.updated', NULL, 'both', 'b', '{}', NULL, NULL);
SELECT results_eq(
  $$ SELECT "user", status, sent_at IS NOT NULL FROM notifications.notification_outbox WHERE title = 'both' ORDER BY status $$,
  $$ VALUES (tests.get_supabase_uid('user_1b'), 'no_subscriptions'::text, true),
            (tests.get_supabase_uid('user_1a'), 'pending'::text, false) $$,
  'only the person with a device waits for the worker; a revoked device does not count');
SELECT is((SELECT array_agg(fn) FROM pg_temp.calls), ARRAY['push-worker'], 'the worker is called at once');

-- 3. More pushes in the same transaction.
SELECT notifications.enqueue_notification(tests.get_supabase_uid('user_1a'), 'second');
SELECT is((SELECT count(*)::int FROM pg_temp.calls), 1, 'one call per transaction is enough');

SELECT pg_temp.new_transaction();
SELECT notifications.enqueue_notification(tests.get_supabase_uid('user_1a'), 'third');
SELECT is((SELECT count(*)::int FROM pg_temp.calls), 1, 'the next transaction calls the worker again');

-- 4. The cron job: a device whose push service did not answer (last_status 0) is tried again.
UPDATE notifications.notification_outbox SET status = 'sent';
UPDATE notifications.notification_outbox SET status = 'pending', attempt_count = 1, next_attempt_at = now() + interval '1 minute'
  WHERE title = 'third';
UPDATE notifications.notification_outbox_targets SET last_status = 0, attempt_count = 1;
SELECT pg_temp.new_transaction();
SELECT is(public.run_push_worker_if_needed()->>'skipped', 'true', 'nothing is due yet');

UPDATE notifications.notification_outbox SET next_attempt_at = now() WHERE title = 'third';
SELECT public.run_push_worker_if_needed();
SELECT is((SELECT count(*)::int FROM pg_temp.calls), 1, 'a push without any answer is retried once it is due');

UPDATE notifications.notification_outbox SET status = 'processing' WHERE title = 'third';
SELECT public.run_push_worker_if_needed();
SELECT is((SELECT count(*)::int FROM pg_temp.calls), 2, 'a job of a run that died is given back and sent');

-- 5. A failing call never undoes what caused the push.
CREATE OR REPLACE FUNCTION public.invoke_edge_function(p_function_name text, p_body jsonb DEFAULT '{}'::jsonb, p_timeout_ms integer DEFAULT 5000)
RETURNS bigint LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'no network'; END $$;
SELECT pg_temp.new_transaction();
SELECT lives_ok(
  $$ SELECT notifications.enqueue_notification(tests.get_supabase_uid('user_1a'), 'offline') $$,
  'a failed worker call does not fail the transaction');
SELECT is((SELECT status FROM notifications.notification_outbox WHERE title = 'offline'), 'pending',
  'the push stays in the queue for the cron job');

SELECT * FROM finish();
ROLLBACK;
