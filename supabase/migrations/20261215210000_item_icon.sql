-- Items are no longer only keys: each item gets an icon picked from a fixed set in the app
-- (names in src/features/keys/itemIcons.tsx). Null shows the default icon.
alter table public.items add column icon text;

drop function public.edit_item(bigint, text, text);

create function public.edit_item(
  p_id bigint,
  p_name text default null,
  p_color text default null,
  p_icon text default null
)
returns public.items
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.items;
begin
  if not coalesce(public.authorize('items.manage'), false) then
    raise exception 'missing permission items.manage (user=%)', auth.uid()::text
      using errcode = '42501';
  end if;

  update public.items
     set name         = coalesce(p_name, name),
         color        = coalesce(p_color, color),
         icon         = coalesce(p_icon, icon),
         "lastUpdate" = now()
   where id = p_id
  returning * into r;

  if not found then
    raise exception 'item % not found', p_id
      using errcode = '23503';
  end if;

  return r;
end;
$$;

revoke all on function public.edit_item(bigint, text, text, text) from public, anon;
grant execute on function public.edit_item(bigint, text, text, text) to authenticated, service_role;
