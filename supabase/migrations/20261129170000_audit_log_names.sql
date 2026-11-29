-- Change log: names instead of ids.
--
-- public.admin_audit_log gains a "names" column: for every value in old_data/new_data whose column is a
-- foreign key to a person, group, event, drink, item, event series, challenge or player, the value maps to
-- that thing's name, e.g. {"<group id>": "Training Karlsruhe"}. Columns are found through the FK
-- catalog, so new tables are covered without changing this function. Things that were deleted since keep
-- their id.

create or replace function private.audit_name(p_target regclass, p_value text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case p_target
    when 'public.user'::regclass then
      (select coalesce(nullif(u."displayName", ''), u.name) from public."user" u where u.id::text = p_value)
    when 'auth.users'::regclass then
      (select coalesce(nullif(u."displayName", ''), u.name) from public."user" u where u.id::text = p_value)
    when 'public.event_group'::regclass then
      (select g.name from public.event_group g where g.id::text = p_value)
    when 'public.events'::regclass then
      (select e.title || ' · ' || to_char(e."startingDateTime" at time zone 'Europe/Berlin', 'DD.MM.YYYY HH24:MI')
         from public.events e where e.id::text = p_value)
    when 'public.drink'::regclass then
      (select d.name from public.drink d where d.id::text = p_value)
    when 'public.items'::regclass then
      (select i.name from public.items i where i.id::text = p_value)
    when 'public.event_series'::regclass then
      (select s.title from public.event_series s where s.id::text = p_value)
    when 'public.challenge'::regclass then
      (select c.name from public.challenge c where c.id::text = p_value)
    when 'games.players'::regclass then
      (select p.display_name from games.players p where p.player::text = p_value)
  end;
$$;

revoke all on function private.audit_name(regclass, text) from public, anon, authenticated;

drop function if exists public.admin_audit_log(bigint, boolean, uuid, text, int);

create function public.admin_audit_log(
  p_before_id bigint default null,
  p_important_only boolean default true,
  p_person uuid default null,
  p_person_role text default 'subject',  -- 'subject' (concerns the person) or 'actor' (done by the person)
  p_limit int default 50
)
returns table (
  id bigint,
  at timestamptz,
  actor_id text,
  actor_name text,
  subject_id uuid,
  subject_name text,
  table_name text,
  op text,
  changed_cols text[],
  old_data jsonb,
  new_data jsonb,
  names jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (coalesce(public.authorize('supabase.admin'), false) or coalesce(public.authorize('admin.audit.view'), false)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
    with entries as (
      select l.*,
             case
               when l.table_name = 'user' then coalesce(l.new_data, l.old_data) ->> 'id'
               else coalesce(l.new_data, l.old_data) ->> 'user'
             end as subject_text
        from audit.log l
       where (p_before_id is null or l.id < p_before_id)
         and (not p_important_only or l.table_name = any (array[
               'history', 'payments', 'vouchers', 'drink', 'items', 'item_history',
               'group_user_mapping', 'group_permissions', 'group_features',
               'permissions', 'features', 'user_direct_grants']))
    ),
    page as (
      select e.*
        from entries e
       where p_person is null
          or (p_person_role = 'actor' and e.actor_id = p_person::text)
          or (p_person_role <> 'actor' and e.subject_text = p_person::text)
       order by e.id desc
       limit least(greatest(p_limit, 1), 200)
    )
    select e.id, e.at, e.actor_id,
           coalesce(nullif(a."displayName", ''), a.name),
           s.id,
           coalesce(nullif(s."displayName", ''), s.name),
           e.table_name, e.op, e.changed_cols,
           e.old_data - 'token', e.new_data - 'token',
           coalesce((
             select jsonb_object_agg(r.val, r.label)
               from (
                 select distinct kv.value #>> '{}' as val,
                        private.audit_name(c.confrelid::regclass, kv.value #>> '{}') as label
                   from (select * from jsonb_each(coalesce(e.old_data, '{}'))
                         union all
                         select * from jsonb_each(coalesce(e.new_data, '{}'))) kv
                   join pg_catalog.pg_attribute att
                     on att.attrelid = to_regclass(quote_ident(e.schema_name) || '.' || quote_ident(e.table_name))
                    and att.attname = kv.key
                   join pg_catalog.pg_constraint c
                     on c.conrelid = att.attrelid and c.contype = 'f' and c.conkey = array[att.attnum]
                  where jsonb_typeof(kv.value) in ('string', 'number')
               ) r
              where r.label is not null
           ), '{}'::jsonb)
      from page e
      left join public."user" a on a.id::text = e.actor_id
      left join public."user" s on s.id::text = e.subject_text
     order by e.id desc;
end;
$$;

revoke all on function public.admin_audit_log(bigint, boolean, uuid, text, int) from public, anon;
grant execute on function public.admin_audit_log(bigint, boolean, uuid, text, int) to authenticated;
