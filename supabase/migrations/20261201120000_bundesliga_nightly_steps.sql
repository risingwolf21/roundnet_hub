-- The nightly Bundesliga refresh ran out of edge-function CPU time after two leagues, so the
-- other leagues and the new games were never loaded. It now runs as one small step every
-- 5 minutes from 00:00 UTC (01:00 Berlin in winter, 02:00 in summer): a league, or new games.
SELECT cron.schedule(
  'bundesliga_nightly_refresh',
  '*/5 0 * * *',
  $$ SELECT public.invoke_edge_function('fetch-bundesliga', '{"action":"nightly"}'::jsonb, 5000); $$
);
