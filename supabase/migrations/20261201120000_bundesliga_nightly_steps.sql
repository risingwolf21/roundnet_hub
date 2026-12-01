-- The nightly Bundesliga refresh ran out of edge-function CPU time after two leagues, so the
-- other leagues and the new games were never loaded. It now runs weekly, as one small step every
-- 5 minutes from Monday 00:00 UTC (01:00 Berlin in winter, 02:00 in summer), after the weekend's
-- match days: a league, or new games.
SELECT cron.schedule(
  'bundesliga_nightly_refresh',
  '*/5 0 * * 1',
  $$ SELECT public.invoke_edge_function('fetch-bundesliga', '{"action":"nightly"}'::jsonb, 5000); $$
);
