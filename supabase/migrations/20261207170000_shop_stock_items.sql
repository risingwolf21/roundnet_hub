-- Shop (part 1): stock items. A group with the feature `shop` sells jerseys and merch from stock.
--
--   * Full members (user, admin) of the group see its items and order. Group admins and full members
--     with the right shop.manage run the shop (shop managers): items, photos, size chart, stock, and
--     every order of the group.
--   * An item has up to two variant axes (e.g. Größe × Farbe). Every item has at least one variant
--     row; an item without axes has one variant with empty values. Stock is kept per variant and
--     counts the pieces still free (open orders are already taken off).
--   * shop_place_order() reserves stock and creates the order in one transaction; the price is copied
--     into the order line. Payment happens outside the app: a manager confirms it (paid) and hands the
--     piece out, in any order. A member can cancel until it is paid or handed out, a manager always;
--     cancelling puts pieces that were not handed out back into stock.
--   * Group orders (Sammelbestellungen) follow in a later migration and reuse shop_orders.
--   * Photos and size charts live in the public bucket `shop` at <item id>/<file>; managers of the
--     item's group upload and delete them.

-- ---------------------------------------------------------------------
-- 1. Right and feature
-- ---------------------------------------------------------------------
insert into public.permissions(name, description)
values ('shop.manage', 'Shop verwalten: Artikel, Bestand und Bestellungen')
on conflict (name) do nothing;

insert into public.features(name, description)
values ('shop', 'Shop für Trikots und Merch')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------
-- 2. Who may see and run a group's shop
-- ---------------------------------------------------------------------
create or replace function public.can_manage_shop(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_user_admin_in_group(p_group)
      or (public.is_full_member_of_group(p_group) and coalesce(public.authorize('shop.manage'), false))
      or coalesce(public.authorize('supabase.admin'), false);
$$;

create or replace function public.can_see_shop(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (public.is_full_member_of_group(p_group)
          and exists (select 1 from public.group_features gf where gf."group" = p_group and gf.feature = 'shop'))
      or public.can_manage_shop(p_group);
$$;

revoke all on function public.can_manage_shop(uuid) from public, anon;
revoke all on function public.can_see_shop(uuid) from public, anon;
grant execute on function public.can_manage_shop(uuid) to authenticated, service_role;
grant execute on function public.can_see_shop(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 3. Tables
-- ---------------------------------------------------------------------
create table if not exists public.shop_items (
  id              uuid primary key default gen_random_uuid(),
  "group"         uuid not null references public.event_group(id) on delete cascade,
  name            text not null constraint shop_items_name_check check (char_length(btrim(name)) between 1 and 80),
  description     text not null default '' constraint shop_items_description_check check (char_length(description) <= 2000),
  price_cents     integer not null constraint shop_items_price_check check (price_cents between 0 and 10000000),
  -- Names of the variant axes, e.g. 'Größe' and 'Farbe'; null = not used.
  axis1           text constraint shop_items_axis1_check check (char_length(btrim(axis1)) between 1 and 30),
  axis2           text constraint shop_items_axis2_check check (char_length(btrim(axis2)) between 1 and 30),
  size_chart_path text,
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  constraint shop_items_axes_check check (axis2 is null or axis1 is not null),
  constraint shop_items_size_chart_check check (size_chart_path is null or size_chart_path ~ ('^' || id::text || '/[^/]+$'))
);

create index if not exists idx_shop_items_group on public.shop_items ("group");

create table if not exists public.shop_item_variants (
  id       uuid primary key default gen_random_uuid(),
  item     uuid not null references public.shop_items(id) on delete cascade,
  value1   text not null default '' constraint shop_item_variants_value1_check check (char_length(value1) <= 30),
  value2   text not null default '' constraint shop_item_variants_value2_check check (char_length(value2) <= 30),
  position smallint not null default 0,
  -- Pieces still free to order.
  stock    integer not null default 0 constraint shop_item_variants_stock_check check (stock between 0 and 100000),
  constraint shop_item_variants_item_values_key unique (item, value1, value2)
);

create index if not exists idx_shop_item_variants_item on public.shop_item_variants (item);

create table if not exists public.shop_item_images (
  id       uuid primary key default gen_random_uuid(),
  item     uuid not null references public.shop_items(id) on delete cascade,
  path     text not null,
  position smallint not null default 0,
  constraint shop_item_images_path_check check (path ~ ('^' || item::text || '/[^/]+$'))
);

create index if not exists idx_shop_item_images_item on public.shop_item_images (item);

create table if not exists public.shop_orders (
  id            uuid primary key default gen_random_uuid(),
  "group"       uuid not null references public.event_group(id) on delete cascade,
  "user"        uuid references public."user"(id) on delete set null,
  created_at    timestamptz not null default now(),
  paid_at       timestamptz,
  paid_by       uuid references public."user"(id) on delete set null,
  handed_out_at timestamptz,
  handed_out_by uuid references public."user"(id) on delete set null,
  cancelled_at  timestamptz,
  cancelled_by  uuid references public."user"(id) on delete set null
);

create index if not exists idx_shop_orders_group on public.shop_orders ("group");
create index if not exists idx_shop_orders_user on public.shop_orders ("user");
create index if not exists idx_shop_orders_paid_by on public.shop_orders (paid_by);
create index if not exists idx_shop_orders_handed_out_by on public.shop_orders (handed_out_by);
create index if not exists idx_shop_orders_cancelled_by on public.shop_orders (cancelled_by);

-- Name, variant and price are copied, so an order reads the same after the item changes.
create table if not exists public.shop_order_lines (
  id               uuid primary key default gen_random_uuid(),
  "order"          uuid not null references public.shop_orders(id) on delete cascade,
  item             uuid references public.shop_items(id) on delete set null,
  variant          uuid references public.shop_item_variants(id) on delete set null,
  item_name        text not null,
  variant_label    text not null default '',
  quantity         integer not null constraint shop_order_lines_quantity_check check (quantity between 1 and 99),
  unit_price_cents integer not null
);

create index if not exists idx_shop_order_lines_order on public.shop_order_lines ("order");
create index if not exists idx_shop_order_lines_item on public.shop_order_lines (item);
create index if not exists idx_shop_order_lines_variant on public.shop_order_lines (variant);

comment on table public.shop_items is 'Shop items of a group (feature shop). Variants and stock in shop_item_variants.';
comment on table public.shop_orders is 'Shop orders. Created through shop_place_order(); status through shop_set_order_status() and shop_cancel_order().';

-- ---------------------------------------------------------------------
-- 4. Row level security
-- ---------------------------------------------------------------------
alter table public.shop_items enable row level security;
alter table public.shop_item_variants enable row level security;
alter table public.shop_item_images enable row level security;
alter table public.shop_orders enable row level security;
alter table public.shop_order_lines enable row level security;

revoke all on public.shop_items, public.shop_item_variants, public.shop_item_images, public.shop_orders, public.shop_order_lines
  from anon, authenticated;
-- Items can be archived but not deleted (orders point to them).
grant select, insert on public.shop_items to authenticated;
grant update (name, description, price_cents, axis1, axis2, size_chart_path, archived_at) on public.shop_items to authenticated;
grant select, insert, update, delete on public.shop_item_variants, public.shop_item_images to authenticated;
-- Orders change only through the functions below.
grant select on public.shop_orders, public.shop_order_lines to authenticated;
grant all on public.shop_items, public.shop_item_variants, public.shop_item_images, public.shop_orders, public.shop_order_lines
  to service_role;

drop policy if exists shop_items_select on public.shop_items;
create policy shop_items_select on public.shop_items for select to authenticated
  using (public.can_see_shop("group"));
drop policy if exists shop_items_insert on public.shop_items;
create policy shop_items_insert on public.shop_items for insert to authenticated
  with check (public.can_manage_shop("group"));
drop policy if exists shop_items_update on public.shop_items;
create policy shop_items_update on public.shop_items for update to authenticated
  using (public.can_manage_shop("group")) with check (public.can_manage_shop("group"));

create or replace function public.shop_item_group(p_item uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select i."group" from public.shop_items i where i.id = p_item;
$$;

revoke all on function public.shop_item_group(uuid) from public, anon;
grant execute on function public.shop_item_group(uuid) to authenticated, service_role;

drop policy if exists shop_item_variants_select on public.shop_item_variants;
create policy shop_item_variants_select on public.shop_item_variants for select to authenticated
  using (public.can_see_shop(public.shop_item_group(item)));
-- One policy per action: a FOR ALL policy would be a second permissive SELECT policy.
drop policy if exists shop_item_variants_insert on public.shop_item_variants;
create policy shop_item_variants_insert on public.shop_item_variants for insert to authenticated
  with check (public.can_manage_shop(public.shop_item_group(item)));
drop policy if exists shop_item_variants_update on public.shop_item_variants;
create policy shop_item_variants_update on public.shop_item_variants for update to authenticated
  using (public.can_manage_shop(public.shop_item_group(item)))
  with check (public.can_manage_shop(public.shop_item_group(item)));
drop policy if exists shop_item_variants_delete on public.shop_item_variants;
create policy shop_item_variants_delete on public.shop_item_variants for delete to authenticated
  using (public.can_manage_shop(public.shop_item_group(item)));

drop policy if exists shop_item_images_select on public.shop_item_images;
create policy shop_item_images_select on public.shop_item_images for select to authenticated
  using (public.can_see_shop(public.shop_item_group(item)));
-- One policy per action: a FOR ALL policy would be a second permissive SELECT policy.
drop policy if exists shop_item_images_insert on public.shop_item_images;
create policy shop_item_images_insert on public.shop_item_images for insert to authenticated
  with check (public.can_manage_shop(public.shop_item_group(item)));
drop policy if exists shop_item_images_update on public.shop_item_images;
create policy shop_item_images_update on public.shop_item_images for update to authenticated
  using (public.can_manage_shop(public.shop_item_group(item)))
  with check (public.can_manage_shop(public.shop_item_group(item)));
drop policy if exists shop_item_images_delete on public.shop_item_images;
create policy shop_item_images_delete on public.shop_item_images for delete to authenticated
  using (public.can_manage_shop(public.shop_item_group(item)));

-- Members see their own orders, managers all orders of their group.
drop policy if exists shop_orders_select on public.shop_orders;
create policy shop_orders_select on public.shop_orders for select to authenticated
  using ("user" = (select auth.uid()) or public.can_manage_shop("group"));

drop policy if exists shop_order_lines_select on public.shop_order_lines;
create policy shop_order_lines_select on public.shop_order_lines for select to authenticated
  using (exists (select 1 from public.shop_orders o where o.id = "order"));

-- Guests (anonymous trial accounts) never see the shop (see 20261109150000_guest_trials, section 7).
do $$
declare
  t text;
begin
  foreach t in array array['shop_items', 'shop_item_variants', 'shop_item_images', 'shop_orders', 'shop_order_lines'] loop
    execute format('drop policy if exists guests_blocked on public.%I', t);
    execute format(
      'create policy guests_blocked on public.%I as restrictive for all to authenticated
         using (not (select public.is_guest())) with check (not (select public.is_guest()))', t);
    perform audit.attach_trigger_for_table('public', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Storage bucket: photos and size charts
-- ---------------------------------------------------------------------
-- Public like the drink and challenge buckets: product photos are not private, and public URLs
-- need no signing. Writes only by managers of the item's group.
insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('shop', 'shop', true, array['image/*', 'application/pdf'], 10485760)
on conflict (id) do update
  set public = true, allowed_mime_types = excluded.allowed_mime_types, file_size_limit = excluded.file_size_limit;

-- The CASE keeps the uuid cast away from other names.
create policy "shop bucket: managers read" on storage.objects for select to authenticated
  using (
    bucket_id = 'shop'
    and case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
             then public.can_manage_shop(public.shop_item_group((storage.foldername(name))[1]::uuid))
             else false end
  );
create policy "shop bucket: managers insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'shop'
    and case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
             then public.can_manage_shop(public.shop_item_group((storage.foldername(name))[1]::uuid))
             else false end
  );
create policy "shop bucket: managers delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'shop'
    and case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
             then public.can_manage_shop(public.shop_item_group((storage.foldername(name))[1]::uuid))
             else false end
  );

-- ---------------------------------------------------------------------
-- 6. What the app reads
-- ---------------------------------------------------------------------
-- The groups whose shop the caller sees, and whether they run it.
create or replace function public.shop_my_groups()
returns table ("group" uuid, name text, color text, can_manage boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.name, g.color, public.can_manage_shop(g.id)
  from public.event_group g
  where exists (select 1 from public.group_features gf where gf."group" = g.id and gf.feature = 'shop')
    and public.can_see_shop(g.id)
    and not coalesce(public.is_guest(), false)
  order by g.name;
$$;

revoke all on function public.shop_my_groups() from public, anon;
grant execute on function public.shop_my_groups() to authenticated;

-- ---------------------------------------------------------------------
-- 7. Ordering and order status
-- ---------------------------------------------------------------------
create or replace function public.shop_place_order(p_variant uuid, p_quantity integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_variant public.shop_item_variants;
  v_item public.shop_items;
  v_order uuid;
begin
  if v_uid is null or public.is_guest() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 99 then
    raise exception 'shop: quantity must be between 1 and 99' using errcode = '22023';
  end if;

  -- Lock the variant, so two people can't both get the last piece.
  select * into v_variant from public.shop_item_variants where id = p_variant for update;
  if not found then
    raise exception 'shop: item not found' using errcode = '22023';
  end if;
  select * into v_item from public.shop_items where id = v_variant.item;

  if not public.is_full_member_of_group(v_item."group")
     or not exists (select 1 from public.group_features gf where gf."group" = v_item."group" and gf.feature = 'shop') then
    raise exception 'forbidden: not a member of the shop''s group' using errcode = '42501';
  end if;
  if v_item.archived_at is not null then
    raise exception 'shop: item not found' using errcode = '22023';
  end if;
  if v_variant.stock < p_quantity then
    raise exception 'shop: out of stock' using errcode = '22023', hint = 'shop_out_of_stock';
  end if;

  update public.shop_item_variants set stock = stock - p_quantity where id = p_variant;

  insert into public.shop_orders ("group", "user") values (v_item."group", v_uid) returning id into v_order;

  insert into public.shop_order_lines ("order", item, variant, item_name, variant_label, quantity, unit_price_cents)
  values (v_order, v_item.id, v_variant.id, v_item.name,
          concat_ws(' · ', nullif(v_variant.value1, ''), nullif(v_variant.value2, '')),
          p_quantity, v_item.price_cents);

  return v_order;
end;
$$;

revoke all on function public.shop_place_order(uuid, integer) from public, anon;
grant execute on function public.shop_place_order(uuid, integer) to authenticated;

-- A member cancels their own order until it is paid or handed out; a manager cancels any order of
-- their group. Pieces that were not handed out go back into stock.
create or replace function public.shop_cancel_order(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.shop_orders;
  v_manager boolean;
begin
  select * into v_order from public.shop_orders where id = p_order for update;
  if not found then
    raise exception 'shop: order not found' using errcode = '22023';
  end if;

  v_manager := public.can_manage_shop(v_order."group");
  if not v_manager then
    if v_order."user" is distinct from auth.uid() or public.is_guest() then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if v_order.paid_at is not null or v_order.handed_out_at is not null then
      raise exception 'shop: order already paid or handed out' using errcode = '22023', hint = 'shop_order_locked';
    end if;
  end if;
  if v_order.cancelled_at is not null then
    return;
  end if;

  if v_order.handed_out_at is null then
    update public.shop_item_variants v
       set stock = v.stock + l.quantity
      from public.shop_order_lines l
     where l."order" = p_order and l.variant = v.id;
  end if;

  update public.shop_orders set cancelled_at = now(), cancelled_by = auth.uid() where id = p_order;
end;
$$;

revoke all on function public.shop_cancel_order(uuid) from public, anon;
grant execute on function public.shop_cancel_order(uuid) to authenticated;

-- Managers tick paid and handed out (in any order) or take it back. NULL leaves a flag as it is.
create or replace function public.shop_set_order_status(p_order uuid, p_paid boolean default null, p_handed_out boolean default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.shop_orders;
begin
  select * into v_order from public.shop_orders where id = p_order for update;
  if not found or not public.can_manage_shop(v_order."group") then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_order.cancelled_at is not null then
    raise exception 'shop: order is cancelled' using errcode = '22023', hint = 'shop_order_cancelled';
  end if;

  update public.shop_orders
     set paid_at       = case when p_paid is null then paid_at when p_paid then coalesce(paid_at, now()) end,
         paid_by       = case when p_paid is null then paid_by when p_paid then coalesce(paid_by, auth.uid()) end,
         handed_out_at = case when p_handed_out is null then handed_out_at when p_handed_out then coalesce(handed_out_at, now()) end,
         handed_out_by = case when p_handed_out is null then handed_out_by when p_handed_out then coalesce(handed_out_by, auth.uid()) end
   where id = p_order;
end;
$$;

revoke all on function public.shop_set_order_status(uuid, boolean, boolean) from public, anon;
grant execute on function public.shop_set_order_status(uuid, boolean, boolean) to authenticated;
