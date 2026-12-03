-- Regression tests for 20261203120000_supabase_advisor_fixes.sql: the Supabase advisor
-- findings fixed there stay fixed, and the merged drink / tournament_costs policies behave as before.
BEGIN;
SELECT plan(10);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

-- ---------------------------------------------------------------------------
-- Advisor lints (same conditions as the Supabase linter, app schemas only)
-- ---------------------------------------------------------------------------
SELECT is(
  (SELECT array_agg(n.nspname || '.' || p.proname ORDER BY 1)
   FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE (n.nspname, p.proname) IN (
       ('public','delete_recurring_events'), ('public','insert_event_with_bring_items'), ('util','sqlstate_label'),
       ('util','jwt_claims'), ('util','jwt_has_permission'), ('games','trg_update_match_team_names'),
       ('public','delete_event'), ('public','delete_event_and_children'), ('audit','_changed_columns'),
       ('games','apply_elo_for_match'), ('public','create_event_transformation_by_key'),
       ('public','revert_transformation_application'), ('util','get_primary_keys'), ('public','run_event_transformations'),
       ('public','apply_transformation_to_event'), ('util','custom_access_token_hook'), ('audit','on_ddl_attach_triggers'),
       ('private','get_table_metadata'), ('games','get_player_short_name'), ('public','reset_reminder_sent_at'))
     AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c WHERE c LIKE 'search_path=%')),
  NULL,
  'functions flagged by the linter have a fixed search_path');

SELECT is(
  (SELECT array_agg(p.schemaname || '.' || p.tablename || ' ' || r || ' ' || c ORDER BY 1)
   FROM (SELECT p.schemaname, p.tablename, r, c
         FROM pg_policies p,
              unnest(CASE WHEN p.roles = '{public}' THEN ARRAY['anon','authenticated'] ELSE p.roles::text[] END) r,
              unnest(CASE p.cmd WHEN 'ALL' THEN ARRAY['SELECT','INSERT','UPDATE','DELETE'] ELSE ARRAY[p.cmd] END) c
         WHERE p.permissive = 'PERMISSIVE' AND r IN ('anon','authenticated')
           AND p.schemaname IN ('public','games','notifications','bundesliga','audit')
         GROUP BY 1, 2, 3, 4 HAVING count(*) > 1) p),
  NULL,
  'at most one permissive policy per table, role and action');

SELECT is(
  (SELECT array_agg(i ORDER BY 1) FROM (
     SELECT string_agg(ic.relname, ',') i
     FROM pg_index x JOIN pg_class ic ON ic.oid = x.indexrelid
     JOIN pg_class t ON t.oid = x.indrelid JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname IN ('public','games','notifications','bundesliga','audit')
     GROUP BY x.indrelid, x.indkey::text, x.indclass::text, coalesce(pg_get_expr(x.indexprs, x.indrelid), ''),
              coalesce(pg_get_expr(x.indpred, x.indrelid), '')
     HAVING count(*) > 1) d),
  NULL,
  'no duplicate indexes');

SELECT is(
  (SELECT array_agg(c.conrelid::regclass || '.' || c.conname ORDER BY 1)
   FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
   WHERE c.contype = 'f' AND n.nspname IN ('public','games','notifications','bundesliga','audit')
     AND NOT EXISTS (SELECT 1 FROM pg_index i
                     WHERE i.indrelid = c.conrelid
                       AND (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
                       AND (i.indkey::int2[])[0:cardinality(c.conkey) - 1] <@ c.conkey)),
  NULL,
  'every foreign key has a covering index');

SELECT ok(
  (SELECT bool_and(EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'notifications' AND p.tablename = t))
   FROM unnest(ARRAY['notification_outbox','notification_outbox_targets']) t),
  'outbox tables have an explicit no-client-access policy');

SELECT is(
  (SELECT array_agg(conname::text ORDER BY 1) FROM pg_constraint
   WHERE conname IN ('events_id_key','event_group_id_key','user_id_key')),
  NULL,
  'unique constraints duplicating primary keys are gone');

SELECT ok(
  (SELECT bool_and(c.confrelid IN ('public.events'::regclass, 'public.event_group'::regclass, 'public."user"'::regclass)
                   AND ix.indisprimary)
   FROM pg_constraint c JOIN pg_index ix ON ix.indexrelid = c.conindid
   WHERE c.contype = 'f'
     AND c.confrelid IN ('public.events'::regclass, 'public.event_group'::regclass, 'public."user"'::regclass)),
  'foreign keys to events, event_group and user use the primary key');

-- ---------------------------------------------------------------------------
-- Behaviour of rewritten policies without other test coverage
-- ---------------------------------------------------------------------------
SELECT tests.create_supabase_user(n, n || '@advisor-test.local') FROM unnest(ARRAY['adv_a', 'adv_b']) n;

INSERT INTO public.tournament_costs (user_id, tournament, category, amount)
SELECT tests.get_supabase_uid(n), 'Advisor test', 'fee', 10 FROM unnest(ARRAY['adv_a', 'adv_b']) n;

SELECT tests.get_supabase_uid('adv_b') AS adv_b \gset
SELECT tests.authenticate_as('adv_a');
SELECT is((SELECT count(*)::int FROM public.tournament_costs WHERE tournament = 'Advisor test'), 1,
  'tournament costs: a player sees only their own rows');
SELECT throws_ok(
  format($$ INSERT INTO public.tournament_costs (user_id, tournament, category, amount) VALUES (%L, 'x', 'fee', 1) $$, :'adv_b'),
  '42501', NULL, 'tournament costs: a player cannot add rows for someone else');
SELECT is((SELECT count(*)::int FROM public.drink WHERE NOT active), 0,
  'drinks: a player without drinks.select sees no inactive drinks');

SELECT * FROM finish();
ROLLBACK;
