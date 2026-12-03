-- Fixes the Supabase security/performance advisor warnings that can be fixed in SQL
-- without changing who may see or do what.
--
-- 1. Fixed search_path on the 20 functions the linter calls "role mutable".
-- 2. Explicit "no client access" policy on the two outbox tables (RLS on, no policy).
-- 3. tournament_costs: auth.uid() evaluated once per query instead of per row.
-- 4. Multiple permissive policies per role/action merged into one (USING / WITH CHECK
--    are OR-ed exactly like Postgres ORs separate permissive policies). FOR ALL policies
--    that overlapped a SELECT policy are split into INSERT/UPDATE/DELETE.
-- 5. Duplicate indexes dropped (the busiest copy stays), duplicate unique constraints on
--    events/event_group/user dropped after pointing their foreign keys at the primary key.
-- 6. Missing indexes for 13 foreign keys; the two never-used GIN indexes on audit.log dropped.

-- ---------------------------------------------------------------------------
-- 1. search_path
-- ---------------------------------------------------------------------------
alter function public.delete_recurring_events(text, timestamptz) set search_path = '';
alter function public.delete_event(uuid) set search_path = '';
alter function public.delete_event_and_children(uuid) set search_path = '';
alter function public.create_event_transformation_by_key(text, interval, jsonb, jsonb, boolean, text) set search_path = '';
alter function public.revert_transformation_application(uuid) set search_path = '';
alter function public.run_event_transformations() set search_path = '';
alter function public.apply_transformation_to_event(uuid, uuid) set search_path = '';
alter function public.reset_reminder_sent_at() set search_path = '';
alter function util.sqlstate_label(text) set search_path = '';
alter function util.jwt_claims() set search_path = '';
alter function util.jwt_has_permission(text) set search_path = '';
alter function util.get_primary_keys(text, text) set search_path = '';
alter function games.trg_update_match_team_names() set search_path = '';
alter function games.apply_elo_for_match(uuid) set search_path = '';
alter function games.get_player_short_name(uuid) set search_path = '';
alter function audit._changed_columns(jsonb, jsonb) set search_path = '';
alter function audit.on_ddl_attach_triggers() set search_path = '';
alter function private.get_table_metadata(text[]) set search_path = '';
-- These two use unqualified public tables/types.
alter function public.insert_event_with_bring_items(jsonb, jsonb) set search_path = public;
alter function util.custom_access_token_hook(jsonb) set search_path = public;

-- ---------------------------------------------------------------------------
-- 2. Outbox tables are only touched by the service role / definer functions.
-- ---------------------------------------------------------------------------
create policy outbox_no_client_access on notifications.notification_outbox
  as restrictive for all to anon, authenticated using (false) with check (false);
create policy outbox_targets_no_client_access on notifications.notification_outbox_targets
  as restrictive for all to anon, authenticated using (false) with check (false);

-- ---------------------------------------------------------------------------
-- 3. tournament_costs (anon never matched: auth.uid() is null for anon)
-- ---------------------------------------------------------------------------
drop policy if exists "own rows only" on public.tournament_costs;
create policy "own rows only" on public.tournament_costs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 4. One permissive policy per role and action
-- ---------------------------------------------------------------------------

-- games.match
drop policy if exists match_delete_own_unscored_constellations on games.match;
drop policy if exists match_delete_participant_or_admin on games.match;
create policy match_delete on games.match for delete to authenticated using (
  (authorize('games.admin'::text)
    or (((select auth.uid()) = a_player_1) or ((select auth.uid()) = a_player_2)
        or ((select auth.uid()) = b_player_1) or ((select auth.uid()) = b_player_2))
       and authorize('games.delete.own'::text))
  or ((created_by = ((select auth.uid()))::text)
      and (select authorize('constellations.use'::text))
      and not games.match_has_sets(id))
);

drop policy if exists match_select_if_public_or_member on games.match;
drop policy if exists match_select_participant_or_admin on games.match;
create policy match_select on games.match for select to authenticated using (
  ((select auth.uid()) = a_player_1) or ((select auth.uid()) = a_player_2)
  or ((select auth.uid()) = b_player_1) or ((select auth.uid()) = b_player_2)
  or authorize('games.admin'::text)
  or games.is_match_public_or_match_member(id)
);

-- notifications.notification_retention: the FOR ALL policy already covers SELECT.
drop policy if exists notification_retention_select_admin on notifications.notification_retention;

-- notifications.notifications
drop policy if exists allow_all_admin_notifiy_users on notifications.notifications;
drop policy if exists notifications_select_own on notifications.notifications;
drop policy if exists notifications_update_own on notifications.notifications;
drop policy if exists notifications_delete_own on notifications.notifications;
create policy notifications_select on notifications.notifications for select to authenticated
  using ("user" = (select auth.uid()) or (select authorize('admin.notify_users'::text)));
create policy notifications_insert_admin on notifications.notifications for insert to authenticated
  with check ((select authorize('admin.notify_users'::text)));
create policy notifications_update on notifications.notifications for update to authenticated
  using ("user" = (select auth.uid()) or (select authorize('admin.notify_users'::text)))
  with check ("user" = (select auth.uid()) or (select authorize('admin.notify_users'::text)));
create policy notifications_delete on notifications.notifications for delete to authenticated
  using ("user" = (select auth.uid()) or (select authorize('admin.notify_users'::text)));

-- notifications.web_push_subscriptions (authorize() is always false for anon)
drop policy if exists webpush_insert_supabase_admin on notifications.web_push_subscriptions;
drop policy if exists webpush_select_self on notifications.web_push_subscriptions;
create policy webpush_select on notifications.web_push_subscriptions for select to authenticated
  using ("user" = (select auth.uid()) or (select authorize('supabase.admin'::text)));

-- public.drink (anon has no grant on this table)
drop policy if exists "Select drinks as user" on public.drink;
drop policy if exists "Allow select with drinks.select permission" on public.drink;
create policy drink_select on public.drink for select to authenticated
  using (active = true or (select authorize('drinks.select'::text)));

-- public.event_attendance_user_mapping
drop policy if exists attendance_select_member on public.event_attendance_user_mapping;
drop policy if exists attendance_select_parent_member on public.event_attendance_user_mapping;
create policy attendance_select on public.event_attendance_user_mapping for select to authenticated
  using (is_member_of_event(event) or is_parent_member_of_event(event));

-- public.event_comments
drop policy if exists comments_select_member on public.event_comments;
drop policy if exists comments_select_parent_member on public.event_comments;
create policy comments_select on public.event_comments for select to authenticated
  using (authorize('event.comment'::text)
         and (is_full_member_of_event(event) or is_parent_member_of_event(event)));

-- public.event_group (anon has no grant on this table)
drop policy if exists groups_select_member on public.event_group;
drop policy if exists groups_select_platform_admin on public.event_group;
drop policy if exists groups_select_public_subgroup on public.event_group;
drop policy if exists groups_select_visible_parent on public.event_group;
create policy groups_select on public.event_group for select to authenticated using (
  (parent_group is null and visible)
  or (is_public and parent_group is not null and is_full_member_of_group(parent_group))
  or is_user_in_group(id)
  or authorize('supabase.admin'::text)
  or authorize('groups.manage.admin'::text)
);

-- public.events
drop policy if exists events_select_member on public.events;
drop policy if exists events_select_parent_member on public.events;
create policy events_select on public.events for select to authenticated
  using (is_user_in_group("group") or is_parent_member_of_group("group"));

-- public.group_features / public.group_permissions: everyone reads, super admins write.
drop policy if exists "Enable everything if user is super admin" on public.group_features;
create policy group_features_insert_admin on public.group_features for insert to authenticated
  with check ((select authorize('supabase.admin'::text)));
create policy group_features_update_admin on public.group_features for update to authenticated
  using ((select authorize('supabase.admin'::text)));
create policy group_features_delete_admin on public.group_features for delete to authenticated
  using ((select authorize('supabase.admin'::text)));

drop policy if exists "Allow everything if user is super admin" on public.group_permissions;
create policy group_permissions_insert_admin on public.group_permissions for insert to authenticated
  with check ((select authorize('supabase.admin'::text)));
create policy group_permissions_update_admin on public.group_permissions for update to authenticated
  using ((select authorize('supabase.admin'::text)));
create policy group_permissions_delete_admin on public.group_permissions for delete to authenticated
  using ((select authorize('supabase.admin'::text)));

-- public.group_user_mapping
drop policy if exists gum_insert_admin on public.group_user_mapping;
drop policy if exists gum_insert_join_request on public.group_user_mapping;
drop policy if exists gum_insert_self_public_open on public.group_user_mapping;
drop policy if exists gum_insert_user_by_group_admin on public.group_user_mapping;
create policy gum_insert on public.group_user_mapping for insert to authenticated with check (
  (("user" = (select auth.uid())) and (role = 'joinRequested'::"GroupRole"))
  or (("user" = (select auth.uid())) and (role = 'user'::"GroupRole") and is_group_public_joinable("group"))
  or ((role = 'user'::"GroupRole") and is_user_admin_in_group("group"))
  or ((role = 'admin'::"GroupRole")
      and (is_user_admin_in_group("group") or authorize('supabase.admin'::text)
           or (authorize('groups.manage.admin'::text) and group_has_no_members("group"))))
);

drop policy if exists gum_select_group_member on public.group_user_mapping;
drop policy if exists gum_select_self on public.group_user_mapping;
create policy gum_select on public.group_user_mapping for select to authenticated
  using ("user" = (select auth.uid()) or is_user_in_group("group") or authorize('supabase.admin'::text));

-- public.history
drop policy if exists history_select_admin on public.history;
drop policy if exists history_select_own on public.history;
create policy history_select on public.history for select to authenticated using (
  "user" = (select auth.uid())
  or authorize('drinks.confirm.payments'::text)
  or authorize('drinks.history.admin'::text)
);

drop policy if exists history_update_admin on public.history;
drop policy if exists history_update_own_open_payment on public.history;
create policy history_update on public.history for update to authenticated
  using (
    authorize('drinks.confirm.payments'::text)
    or (("user" = (select auth.uid())) and exists (
      select 1 from payments p
      where p.id = history.payment and p."user" = (select auth.uid()) and p."paymentState" = 'Open'::"PaymentState"))
  )
  with check (
    authorize('drinks.confirm.payments'::text)
    or (("user" = (select auth.uid())) and exists (
      select 1 from payments p
      where p.id = history.payment and p."user" = (select auth.uid()) and p."paymentState" = 'Open'::"PaymentState"))
  );

-- public.user_direct_grants
drop policy if exists udg_admin_write on public.user_direct_grants;
drop policy if exists udg_grants_manager_read on public.user_direct_grants;
drop policy if exists udg_self_read on public.user_direct_grants;
create policy udg_select on public.user_direct_grants for select to authenticated using (
  "user" = (select auth.uid())
  or (select authorize('grants.manage'::text))
  or authorize('supabase.admin'::text)
);
create policy udg_admin_insert on public.user_direct_grants for insert to authenticated
  with check (authorize('supabase.admin'::text));
create policy udg_admin_update on public.user_direct_grants for update to authenticated
  using (authorize('supabase.admin'::text)) with check (authorize('supabase.admin'::text));
create policy udg_admin_delete on public.user_direct_grants for delete to authenticated
  using (authorize('supabase.admin'::text));

-- ---------------------------------------------------------------------------
-- 5. Duplicate indexes and unique constraints
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('games.ix_elo_history_user_fkey',               'games.idx_elo_history_user'),
      ('games.idx_elo_history_match',                  'games.ix_elo_history_match'),
      ('games.ix_match_event_fkey',                    'games.match_event_idx'),
      ('games.ix_sets_match_fkey',                     'games.sets_match_idx'),
      ('notifications.ix_notifications_user_uuid_fkey','notifications.idx_notifications_notifications_user'),
      ('notifications.notifications_user_idx',         'notifications.idx_notifications_notifications_user'),
      ('public.idx_challenge_stats_user',              'public.ix_challenge_stats_user_fkey'),
      ('public.challenge_stats_challenge_idx',         'public.ix_challenge_stats_challenge_fkey'),
      ('public.idx_challenge_stats_challenge',         'public.ix_challenge_stats_challenge_fkey'),
      ('public.idx_eaum_event',                        'public.event_attendance_user_mapping_event_idx'),
      ('public.ix_event_attendance_event_state',       'public.idx_eaum_event_state'),
      ('public.event_comments_event_idx',              'public.idx_event_comments_event'),
      ('public.ix_event_comments_event_fkey',          'public.idx_event_comments_event'),
      ('public.idx_event_comments_reply_to',           'public.ix_event_comments_reply_to_fkey'),
      ('public.idx_group_features_group',              'public.ix_group_features_group_fkey'),
      ('public.group_user_mapping_group_idx',          'public.idx_gum_group'),
      ('public.ix_group_user_mapping_group_fkey',      'public.idx_gum_group'),
      ('public.idx_gum_user',                          'public.group_user_mapping_user_idx1'),
      ('public.ix_history_user_uuid_fkey',             'public.idx_history_user'),
      ('public.idx_items_group',                       'public.ix_items_group_fkey'),
      ('public.idx_vouchers_user',                     'public.ix_vouchers_user_fkey')
    ) v(drop_idx, keep_idx)
  loop
    -- Only drop a copy when the one we keep is really there.
    if to_regclass(r.keep_idx) is not null then
      execute format('drop index if exists %s', r.drop_idx);
    end if;
  end loop;
end $$;

-- events_id_key, event_group_id_key and user_id_key duplicate the primary keys, but all
-- foreign keys point at them. Re-create those foreign keys (same definition) so they use
-- the primary key, then drop the duplicate constraint.
do $$
declare
  r record;
  fk record;
  fks jsonb;
begin
  for r in
    select * from (values
      ('public.events'::regclass, 'events_id_key'),
      ('public.event_group'::regclass, 'event_group_id_key'),
      ('public."user"'::regclass, 'user_id_key')
    ) v(tbl, con)
  loop
    continue when not exists (select 1 from pg_constraint where conrelid = r.tbl and conname = r.con)
               or not exists (select 1 from pg_constraint where conrelid = r.tbl and contype = 'p');

    select coalesce(jsonb_agg(jsonb_build_object(
             'rel', c.conrelid::regclass::text, 'name', c.conname, 'def', pg_get_constraintdef(c.oid))), '[]')
      into fks
      from pg_constraint c
     where c.contype = 'f'
       and c.conindid = (select conindid from pg_constraint where conrelid = r.tbl and conname = r.con);

    for fk in select * from jsonb_to_recordset(fks) as x(rel text, name text, def text) loop
      execute format('alter table %s drop constraint %I', fk.rel, fk.name);
    end loop;

    execute format('alter table %s drop constraint %I', r.tbl, r.con);

    for fk in select * from jsonb_to_recordset(fks) as x(rel text, name text, def text) loop
      execute format('alter table %s add constraint %I %s', fk.rel, fk.name, fk.def);
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Foreign key indexes; unused audit GIN indexes (nothing filters on these columns)
-- ---------------------------------------------------------------------------
create index if not exists ix_encounters_league_group on bundesliga.encounters (league_id, pz_group_id);
create index if not exists ix_encounters_league_team1 on bundesliga.encounters (league_id, team1_id);
create index if not exists ix_encounters_league_team2 on bundesliga.encounters (league_id, team2_id);
create index if not exists ix_lineups_league_team on bundesliga.lineups (league_id, pz_team_id);
create index if not exists ix_lineups_published_by on bundesliga.lineups (published_by);
create index if not exists ix_md_groups_league_matchday on bundesliga.md_groups (league_id, pz_matchday_id);
create index if not exists ix_match_a_player_1 on games.match (a_player_1);
create index if not exists ix_match_a_player_2 on games.match (a_player_2);
create index if not exists ix_match_b_player_1 on games.match (b_player_1);
create index if not exists ix_match_b_player_2 on games.match (b_player_2);
create index if not exists ix_history_drink on public.history (drink);
create index if not exists ix_tournament_costs_user on public.tournament_costs (user_id);
create index if not exists ix_trial_invites_created_by on public.trial_invites (created_by);

drop index if exists audit.idx_audit_log_rowpk_gin;
drop index if exists audit.idx_audit_log_changedcols_gin;
