-- 20261219110000_realtime_publication: the tables the app listens to live are in the
-- supabase_realtime publication, so subscriptions receive changes (tenants can't drift apart).
BEGIN;
SELECT plan(1);

SELECT set_eq(
  $$ SELECT format('%s.%s', schemaname, tablename) FROM pg_publication_tables WHERE pubname = 'supabase_realtime' $$,
  ARRAY[
    'public.user_direct_grants',
    'public.group_user_mapping',
    'public.group_permissions',
    'public.group_features',
    'public.event_comments',
    'games.match',
    'games.sets'
  ],
  'live tables are published to supabase_realtime'
);

SELECT * FROM finish();
ROLLBACK;
