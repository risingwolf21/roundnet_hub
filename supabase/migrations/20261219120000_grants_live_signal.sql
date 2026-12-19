-- Live permissions without telling everyone about other users' grants.
-- 20261219110000 published user_direct_grants, group_user_mapping, group_permissions and group_features. Realtime
-- skips RLS on DELETE and sends the old primary key to every client listening to the table, so all signed-in users
-- learned who lost which grant and who left which group. Instead, triggers bump one row per affected user in
-- user_grants_changed; RLS lets a user see only their own row, and only INSERT/UPDATE of it are listened to.

create table public.user_grants_changed (
  "user" uuid primary key references public."user"(id) on delete cascade,
  changed_at timestamptz not null default now()
);

alter table public.user_grants_changed enable row level security;

create policy user_grants_changed_select on public.user_grants_changed
  for select to authenticated
  using ("user" = (select auth.uid()));

revoke all on table public.user_grants_changed from anon, authenticated;
grant select on table public.user_grants_changed to authenticated;

-- Bumps the row of every user whose grants (user_grants_view) may have changed.
create or replace function private.touch_user_grants_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected uuid[];
begin
  if tg_table_name in ('user_direct_grants', 'group_user_mapping') then
    affected := case tg_op
      when 'INSERT' then array[new."user"]
      when 'DELETE' then array[old."user"]
      else array[old."user", new."user"]
    end;
  else
    -- group_permissions / group_features: every member of the group.
    select array_agg(gum."user") into affected
    from public.group_user_mapping gum
    where gum."group" in (
      case when tg_op <> 'INSERT' then old."group" end,
      case when tg_op <> 'DELETE' then new."group" end
    );
  end if;

  insert into public.user_grants_changed ("user")
  select distinct u
  from unnest(affected) as u
  -- Skips users that are being deleted (cascades from public.user).
  where exists (select 1 from public."user" pu where pu.id = u)
  on conflict ("user") do update set changed_at = now();

  return null;
end;
$$;

revoke all on function private.touch_user_grants_changed() from public, anon, authenticated;

create trigger user_grants_changed_direct
  after insert or update or delete on public.user_direct_grants
  for each row execute function private.touch_user_grants_changed();

create trigger user_grants_changed_membership
  after insert or update or delete on public.group_user_mapping
  for each row execute function private.touch_user_grants_changed();

create trigger user_grants_changed_group_permissions
  after insert or update or delete on public.group_permissions
  for each row execute function private.touch_user_grants_changed();

create trigger user_grants_changed_group_features
  after insert or update or delete on public.group_features
  for each row execute function private.touch_user_grants_changed();

-- Publication: the signal table instead of the grant tables (idempotent, tenants may differ).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'public.user_direct_grants',
    'public.group_user_mapping',
    'public.group_permissions',
    'public.group_features'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND format('%I.%I', schemaname, tablename) = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE %s', t);
    END IF;
  END LOOP;
END $$;

alter publication supabase_realtime add table public.user_grants_changed;
