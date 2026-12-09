-- Shop (part 3): prices per variant, custom fields for stock items, a surcharge per field and the
-- field kind `code`.
--
--   * Stock items can ask for custom fields per piece too (e.g. initials on slippers), not only items
--     of a group order round. shop_place_order() takes the values like shop_submit_round_order().
--   * A field can cost extra (price_cents, per piece). It is charged only when the field is filled,
--     so an optional field with a surcharge is a paid extra. The surcharge is added to the order
--     line's unit price.
--   * Kind `code`: capital letters and digits only, up to max_length (e.g. 2 for initials). Values are
--     stored in capitals.
--   * A variant can have its own price (shop_item_variants.price_cents, e.g. the long sleeve of a
--     jersey); null = the item's price. Orders copy the variant's price plus the surcharges.

alter table public.shop_item_variants add column if not exists price_cents integer;
alter table public.shop_item_variants drop constraint if exists shop_item_variants_price_check;
alter table public.shop_item_variants add constraint shop_item_variants_price_check check (price_cents between 0 and 10000000);

alter table public.shop_item_fields add column if not exists price_cents integer not null default 0;
alter table public.shop_item_fields drop constraint if exists shop_item_fields_price_check;
alter table public.shop_item_fields add constraint shop_item_fields_price_check check (price_cents between 0 and 100000);

alter table public.shop_item_fields drop constraint if exists shop_item_fields_kind_check;
alter table public.shop_item_fields add constraint shop_item_fields_kind_check check (kind in ('text', 'number', 'choice', 'code'));

-- Checks the values a buyer entered for an item's fields (p_values: { "<field id>": "value", ... }).
-- Returns the values with their labels for the order line, and the surcharge per piece.
create or replace function public.shop_line_fields(p_item uuid, p_values jsonb, out fields jsonb, out surcharge_cents integer)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_field public.shop_item_fields;
  v_value text;
  v_valid boolean;
begin
  fields := '[]'::jsonb;
  surcharge_cents := 0;
  for v_field in select * from public.shop_item_fields f where f.item = p_item order by f.position, f.id loop
    v_value := nullif(btrim(coalesce(p_values ->> v_field.id::text, '')), '');
    if v_value is null then
      if v_field.required then
        raise exception 'shop: % is required', v_field.label using errcode = '22023', hint = 'shop_field_invalid';
      end if;
      continue;
    end if;
    if v_field.kind = 'code' then
      v_value := upper(v_value);
    end if;
    if v_field.kind = 'number' and v_value ~ '^-?[0-9]{1,9}$' then
      v_valid := v_value::integer between coalesce(v_field.min_value, -999999999) and coalesce(v_field.max_value, 999999999);
    else
      v_valid := (v_field.kind = 'text' and char_length(v_value) <= coalesce(v_field.max_length, 100))
              or (v_field.kind = 'code' and v_value ~ '^[A-Z0-9]+$' and char_length(v_value) <= coalesce(v_field.max_length, 100))
              or (v_field.kind = 'choice' and v_value = any (v_field.options));
    end if;
    if not v_valid then
      raise exception 'shop: invalid value for %', v_field.label using errcode = '22023', hint = 'shop_field_invalid';
    end if;
    fields := fields || jsonb_build_object('field', v_field.id, 'label', v_field.label, 'value', v_value);
    surcharge_cents := surcharge_cents + v_field.price_cents;
  end loop;
end;
$$;

revoke all on function public.shop_line_fields(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.shop_line_fields(uuid, jsonb) to service_role;

-- Stock orders now take field values and use the variant's price.
drop function if exists public.shop_place_order(uuid, integer);
create or replace function public.shop_place_order(p_variant uuid, p_quantity integer, p_fields jsonb default '{}'::jsonb)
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
  v_fields jsonb;
  v_surcharge integer;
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
  if v_item.archived_at is not null or v_item.round is not null then
    raise exception 'shop: item not found' using errcode = '22023';
  end if;
  if v_variant.stock < p_quantity then
    raise exception 'shop: out of stock' using errcode = '22023', hint = 'shop_out_of_stock';
  end if;

  select f.fields, f.surcharge_cents into v_fields, v_surcharge from public.shop_line_fields(v_item.id, p_fields) f;

  update public.shop_item_variants set stock = stock - p_quantity where id = p_variant;

  insert into public.shop_orders ("group", "user") values (v_item."group", v_uid) returning id into v_order;

  insert into public.shop_order_lines ("order", item, variant, item_name, variant_label, quantity, unit_price_cents, fields)
  values (v_order, v_item.id, v_variant.id, v_item.name,
          concat_ws(' · ', nullif(v_variant.value1, ''), nullif(v_variant.value2, '')),
          p_quantity, coalesce(v_variant.price_cents, v_item.price_cents) + v_surcharge, v_fields);

  return v_order;
end;
$$;

revoke all on function public.shop_place_order(uuid, integer, jsonb) from public, anon;
grant execute on function public.shop_place_order(uuid, integer, jsonb) to authenticated;

-- Round orders: same field check, variant price plus surcharge as unit price.
create or replace function public.shop_submit_round_order(p_round uuid, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_round public.shop_rounds;
  v_order public.shop_orders;
  v_line jsonb;
  v_quantity integer;
  v_variant public.shop_item_variants;
  v_item public.shop_items;
  v_fields jsonb;
  v_surcharge integer;
begin
  if v_uid is null or public.is_guest() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_round from public.shop_rounds where id = p_round;
  if not found or v_round.opened_at is null then
    raise exception 'shop: round not found' using errcode = '22023';
  end if;
  if not public.is_full_member_of_group(v_round."group")
     or not exists (select 1 from public.group_features gf where gf."group" = v_round."group" and gf.feature = 'shop') then
    raise exception 'forbidden: not a member of the shop''s group' using errcode = '42501';
  end if;
  if not public.shop_round_accepts_orders(v_round) then
    raise exception 'shop: round is closed' using errcode = '22023', hint = 'shop_round_closed';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 50 then
    raise exception 'shop: between 1 and 50 lines' using errcode = '22023';
  end if;

  select * into v_order from public.shop_orders where round = p_round and "user" = v_uid for update;
  if found and (v_order.paid_at is not null or v_order.handed_out_at is not null) then
    raise exception 'shop: order already paid or handed out' using errcode = '22023', hint = 'shop_order_locked';
  end if;

  if v_order.id is null then
    insert into public.shop_orders ("group", "user", round) values (v_round."group", v_uid, p_round) returning * into v_order;
  else
    update public.shop_orders set cancelled_at = null, cancelled_by = null where id = v_order.id;
    delete from public.shop_order_lines where "order" = v_order.id;
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_quantity := case when jsonb_typeof(v_line -> 'quantity') = 'number' then (v_line ->> 'quantity')::numeric::integer end;
    if v_quantity is null or v_quantity not between 1 and 99 then
      raise exception 'shop: quantity must be between 1 and 99' using errcode = '22023';
    end if;

    select v.* into v_variant from public.shop_item_variants v
     where v.id = case when (v_line ->> 'variant') ~* '^[0-9a-f-]{36}$' then (v_line ->> 'variant')::uuid end;
    select i.* into v_item from public.shop_items i where i.id = v_variant.item;
    if v_variant.id is null or v_item.round is distinct from p_round or v_item.archived_at is not null then
      raise exception 'shop: item not found' using errcode = '22023';
    end if;

    select f.fields, f.surcharge_cents into v_fields, v_surcharge from public.shop_line_fields(v_item.id, v_line -> 'fields') f;

    insert into public.shop_order_lines ("order", item, variant, item_name, variant_label, quantity, unit_price_cents, fields)
    values (v_order.id, v_item.id, v_variant.id, v_item.name,
            concat_ws(' · ', nullif(v_variant.value1, ''), nullif(v_variant.value2, '')),
            v_quantity, coalesce(v_variant.price_cents, v_item.price_cents) + v_surcharge, v_fields);
  end loop;

  return v_order.id;
end;
$$;
