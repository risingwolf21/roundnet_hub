-- Live updates (Supabase Realtime, Postgres Changes) for permissions, event comments and matches.
-- The app already subscribed to some of these tables, but the supabase_realtime publication was never
-- managed by a migration: Karlsruhe published nothing, Munich two tables added by hand, so the
-- subscriptions silently received nothing. Idempotent, so tenants that already have a table keep it.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'public.user_direct_grants',
    'public.group_user_mapping',
    'public.group_permissions',
    'public.group_features',
    'public.event_comments',
    'games.match',
    'games.sets'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND format('%I.%I', schemaname, tablename) = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %s', t);
    END IF;
  END LOOP;
END $$;
