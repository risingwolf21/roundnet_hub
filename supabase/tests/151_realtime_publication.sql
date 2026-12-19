-- 20261219110000_realtime_publication: the tables the app listens to live are in the
-- supabase_realtime publication, so subscriptions receive changes (tenants can't drift apart).
BEGIN;
SELECT plan(1);

SELECT set_eq(
  $$ SELECT format('%s.%s', schemaname, tablename) FROM pg_publication_tables WHERE pubname = 'supabase_realtime' $$,
  -- Grant tables are left out on purpose (20261219120000_grants_live_signal): Realtime sends DELETEs of a published
  -- table to every listener without RLS, which would tell everyone who lost which grant.
  ARRAY[
    'public.user_grants_changed',
    'public.event_comments',
    'games.match',
    'games.sets'
  ],
  'live tables are published to supabase_realtime'
);

SELECT * FROM finish();
ROLLBACK;
