-- 20261129140000_audit_log_everything_30_days: every change people make is audited, machine noise
-- and secrets are not, last visits are not, and entries are kept 30 days.
BEGIN;
SELECT plan(8);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- Tables that are deliberately not audited. A new table goes here or gets
-- `select audit.attach_trigger_for_table(...)` in its migration.
-- user_grants_changed is only a live-update signal; the grant changes behind it are audited.
\set skip '{public.calendar_feed_tokens,public.user_grants_changed,public.challenge_stats_meta,games.players,games.hub_index,games.elo_history,notifications.notification_outbox,notifications.notification_outbox_targets,notifications.notification_retention,notifications.notifications,notifications.web_push_subscriptions}'

SELECT is(
  (SELECT array_agg(t.schemaname || '.' || t.tablename ORDER BY 1)
   FROM pg_tables t
   WHERE t.schemaname IN ('public', 'games', 'notifications')
     AND NOT (t.schemaname || '.' || t.tablename = ANY (:'skip'::text[]))
     AND NOT EXISTS (
       SELECT 1 FROM pg_trigger tg
       WHERE tg.tgrelid = (quote_ident(t.schemaname) || '.' || quote_ident(t.tablename))::regclass
         AND tg.tgfoid = 'audit.log_change()'::regprocedure)),
  NULL,
  'every table people change is audited');

SELECT is(
  (SELECT count(*)::int FROM pg_trigger tg
   JOIN pg_class c ON c.oid = tg.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE tg.tgfoid = 'audit.log_change()'::regprocedure
     AND n.nspname || '.' || c.relname = ANY (:'skip'::text[])),
  0,
  'machine noise and secrets are not audited');

\set grp '00000000-0000-0000-0000-0000000011d1'
INSERT INTO public.event_group(id, name, visible, is_public) VALUES (:'grp', 'AuditGrp', true, true);
SELECT tests.create_supabase_user('au_user', 'au_user@audit.test');

INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group")
VALUES ('au-ev','Audit','—', now()+interval '1 day', now()+interval '1 day 2 hours', :'grp');
SELECT is((SELECT count(*)::int FROM audit.log WHERE table_name = 'events' AND new_data->>'key' = 'au-ev'), 1,
          'a new event is logged');

SELECT count(*) AS before FROM audit.log WHERE table_name = 'user' \gset
UPDATE public."user" SET last_seen_at = now() WHERE id = tests.get_supabase_uid('au_user');
SELECT is((SELECT count(*)::int FROM audit.log WHERE table_name = 'user'), :'before'::int,
          'a last visit alone is not logged');

UPDATE public."user" SET "displayName" = 'Audit Renamed' WHERE id = tests.get_supabase_uid('au_user');
SELECT is((SELECT changed_cols FROM audit.log WHERE table_name = 'user' ORDER BY id DESC LIMIT 1),
          ARRAY['displayName'],
          'a profile change is logged');

SELECT is((SELECT count(*)::int FROM cron.job WHERE jobname = 'audit_log_retention' AND command LIKE '%audit.run_retention()%'), 1,
          'old entries are cleaned up nightly');

-- Retention keeps 30 days.
INSERT INTO audit.log(at, actor_id, schema_name, table_name, op, row_pk, new_data)
VALUES (now() - interval '31 days', 'system', 'public', 'history', 'INSERT', '{"id":-1}', '{}'),
       (now() - interval '29 days', 'system', 'public', 'history', 'INSERT', '{"id":-2}', '{}');
SELECT audit.run_retention();
SELECT is((SELECT count(*)::int FROM audit.log WHERE row_pk = '{"id":-1}'), 0, 'entries older than 30 days are removed');
SELECT is((SELECT count(*)::int FROM audit.log WHERE row_pk = '{"id":-2}'), 1, 'entries of the last 30 days stay');

SELECT * FROM finish();
ROLLBACK;
