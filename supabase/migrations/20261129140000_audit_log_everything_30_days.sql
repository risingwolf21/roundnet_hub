-- Log every change people make, keep it 30 days.
--
--   1. Audit triggers on every table in public, games and notifications, except machine noise
--      (notification queue and inbox, push subscriptions, Playerzone/ELO sync, Bundesliga import,
--      computed challenge stats, background errors) and secrets (calendar feed tokens).
--   2. public.user: updates that only set last_seen_at are not logged.
--   3. Keep 30 days instead of 90.
--
-- A new table needs `select audit.attach_trigger_for_table(...)` in its migration; the database
-- test 122_audit_everything fails for any table that has none and is not on the skip list.
--
-- The table's free space is given back once by hand after deploy (VACUUM FULL audit.log), as VACUUM
-- cannot run inside a migration.

-- ---------------------------------------------------------------------
-- 1. Audit every table people change
-- ---------------------------------------------------------------------
do $$
declare
  v_skip text[] := array[
    'public.user',  -- step 2
    'public.calendar_feed_tokens',
    'public.challenge_stats_meta',
    'games.players', 'games.elo_history', 'games.elo_calc_log',
    'notifications.notification_outbox', 'notifications.notification_outbox_targets',
    'notifications.notification_retention', 'notifications.notifications',
    'notifications.web_push_subscriptions'
  ];
  r record;
begin
  for r in
    select schemaname, tablename
    from pg_tables
    where schemaname in ('public', 'games', 'notifications')
      and not (schemaname || '.' || tablename = any (v_skip))
  loop
    perform audit.attach_trigger_for_table(r.schemaname, r.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2. public.user without last visits
-- ---------------------------------------------------------------------
drop trigger if exists trg_audit_user on public."user";
create trigger trg_audit_user
  after insert or delete on public."user"
  for each row execute function audit.log_change();

drop trigger if exists trg_audit_user_update on public."user";
create trigger trg_audit_user_update
  after update on public."user"
  for each row
  when ((to_jsonb(old) - 'last_seen_at') is distinct from (to_jsonb(new) - 'last_seen_at'))
  execute function audit.log_change();

-- ---------------------------------------------------------------------
-- 3. Keep 30 days
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit.run_retention()
 RETURNS bigint
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'audit', 'public', 'pg_temp'
AS $function$
  select audit.retention_cleanup(30);
$function$;
