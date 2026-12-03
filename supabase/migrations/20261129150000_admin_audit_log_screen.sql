-- Change log screen for admins: a new right and one function that reads audit.log with names.
--
-- audit.log is readable only with supabase.admin (RLS). This SECURITY DEFINER function lets holders of
-- admin.audit.view page through it, newest first, with the names of who changed something and whom it
-- concerns ("subject": the row's "user" column, or the user row itself). Invite tokens are left out.

INSERT INTO public.permissions(name, description)
VALUES ('admin.audit.view', 'Änderungsprotokoll ansehen')
ON CONFLICT (name) DO NOTHING;

create or replace function public.admin_audit_log(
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
  new_data jsonb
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
    )
    select e.id, e.at, e.actor_id,
           coalesce(a."displayName", a.name),
           s.id,
           coalesce(s."displayName", s.name),
           e.table_name, e.op, e.changed_cols,
           e.old_data - 'token', e.new_data - 'token'
      from entries e
      left join public."user" a on a.id::text = e.actor_id
      left join public."user" s on s.id::text = e.subject_text
     where p_person is null
        or (p_person_role = 'actor' and e.actor_id = p_person::text)
        or (p_person_role <> 'actor' and e.subject_text = p_person::text)
     order by e.id desc
     limit least(greatest(p_limit, 1), 200);
end;
$$;

revoke all on function public.admin_audit_log(bigint, boolean, uuid, text, int) from public, anon;
grant execute on function public.admin_audit_log(bigint, boolean, uuid, text, int) to authenticated;
