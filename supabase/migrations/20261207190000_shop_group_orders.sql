-- Shop (part 2): group orders (Sammelbestellungen).
--
--   * A shop manager creates an order round (shop_rounds) with a deadline and adds items to it
--     (shop_items.round). Round items have no stock: members order what they want, the manager
--     orders the sum from the supplier after the deadline.
--   * A round is a draft until the manager opens it (opened_at); members only see opened rounds.
--     At the deadline a cron job closes it (closed_at); the manager can also close it early or open
--     it again with a new deadline. When the goods are in, the manager marks it arrived (arrived_at)
--     and hands the pieces out per order as before.
--   * Round items can ask for custom fields per piece (shop_item_fields, e.g. a name or number for
--     the jersey). Values are copied into the order line with the field's label.
--   * Each member has one order per round. shop_submit_round_order() replaces its lines until the
--     deadline; the member can cancel it until then. Payment works as for stock orders.
--   * 24 hours before the deadline, members of the group who have not ordered get one reminder push.

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table if not exists public.shop_rounds (
  id               uuid primary key default gen_random_uuid(),
  "group"          uuid not null references public.event_group(id) on delete cascade,
  name             text not null constraint shop_rounds_name_check check (char_length(btrim(name)) between 1 and 80),
  closes_at        timestamptz not null,
  opened_at        timestamptz,
  closed_at        timestamptz,
  arrived_at       timestamptz,
  reminder_sent_at timestamptz,
  created_at       timestamptz not null default now(),
  -- Target of the (round, group) foreign keys below, so an item or order is always in its round's group.
  constraint shop_rounds_id_group_key unique (id, "group")
);

create index if not exists idx_shop_rounds_group on public.shop_rounds ("group");

alter table public.shop_items add column if not exists round uuid;
alter table public.shop_items drop constraint if exists shop_items_round_fkey;
alter table public.shop_items add constraint shop_items_round_fkey
  foreign key (round, "group") references public.shop_rounds(id, "group") on delete cascade;
create index if not exists idx_shop_items_round on public.shop_items (round, "group");

alter table public.shop_orders add column if not exists round uuid;
alter table public.shop_orders drop constraint if exists shop_orders_round_fkey;
alter table public.shop_orders add constraint shop_orders_round_fkey
  foreign key (round, "group") references public.shop_rounds(id, "group");
alter table public.shop_orders drop constraint if exists shop_orders_round_user_key;
alter table public.shop_orders add constraint shop_orders_round_user_key unique (round, "user");
create index if not exists idx_shop_orders_round on public.shop_orders (round, "group");

-- [{ "field": id, "label": "Name", "value": "Karl" }, ...] in the item's field order.
alter table public.shop_order_lines add column if not exists fields jsonb not null default '[]'::jsonb;

create table if not exists public.shop_item_fields (
  id         uuid primary key default gen_random_uuid(),
  item       uuid not null references public.shop_items(id) on delete cascade,
  label      text not null constraint shop_item_fields_label_check check (char_length(btrim(label)) between 1 and 40),
  kind       text not null constraint shop_item_fields_kind_check check (kind in ('text', 'number', 'choice')),
  required   boolean not null default true,
  -- text: longest value; number: allowed range (whole numbers); choice: the options.
  max_length smallint constraint shop_item_fields_max_length_check check (max_length between 1 and 100),
  min_value  integer,
  max_value  integer,
  options    text[] not null default '{}',
  position   smallint not null default 0,
  constraint shop_item_fields_range_check check (min_value is null or max_value is null or min_value <= max_value),
  constraint shop_item_fields_options_check check (kind <> 'choice' or cardinality(options) between 1 and 30)
);

create index if not exists idx_shop_item_fields_item on public.shop_item_fields (item);

comment on table public.shop_rounds is 'Group order rounds (Sammelbestellungen) of a shop. Items with shop_items.round belong to one.';

-- ---------------------------------------------------------------------
-- 2. Row level security
-- ---------------------------------------------------------------------
alter table public.shop_rounds enable row level security;
alter table public.shop_item_fields enable row level security;

revoke all on public.shop_rounds, public.shop_item_fields from anon, authenticated;
grant select, insert, delete on public.shop_rounds to authenticated;
grant update (name, closes_at, opened_at, closed_at, arrived_at) on public.shop_rounds to authenticated;
grant select, insert, update, delete on public.shop_item_fields to authenticated;
grant all on public.shop_rounds, public.shop_item_fields to service_role;

drop policy if exists shop_rounds_select on public.shop_rounds;
create policy shop_rounds_select on public.shop_rounds for select to authenticated
  using (public.can_manage_shop("group") or (opened_at is not null and public.can_see_shop("group")));
drop policy if exists shop_rounds_insert on public.shop_rounds;
create policy shop_rounds_insert on public.shop_rounds for insert to authenticated
  with check (public.can_manage_shop("group"));
drop policy if exists shop_rounds_update on public.shop_rounds;
create policy shop_rounds_update on public.shop_rounds for update to authenticated
  using (public.can_manage_shop("group")) with check (public.can_manage_shop("group"));
-- Only drafts can be deleted; an opened round may have orders.
drop policy if exists shop_rounds_delete on public.shop_rounds;
create policy shop_rounds_delete on public.shop_rounds for delete to authenticated
  using (opened_at is null and public.can_manage_shop("group"));

-- Items of a draft round stay hidden from members (the round itself is hidden by its policy).
drop policy if exists shop_items_select on public.shop_items;
create policy shop_items_select on public.shop_items for select to authenticated
  using (public.can_see_shop("group") and (round is null or exists (select 1 from public.shop_rounds r where r.id = round)));

drop policy if exists shop_item_fields_select on public.shop_item_fields;
create policy shop_item_fields_select on public.shop_item_fields for select to authenticated
  using (public.can_see_shop(public.shop_item_group(item)));
drop policy if exists shop_item_fields_insert on public.shop_item_fields;
create policy shop_item_fields_insert on public.shop_item_fields for insert to authenticated
  with check (public.can_manage_shop(public.shop_item_group(item)));
drop policy if exists shop_item_fields_update on public.shop_item_fields;
create policy shop_item_fields_update on public.shop_item_fields for update to authenticated
  using (public.can_manage_shop(public.shop_item_group(item)))
  with check (public.can_manage_shop(public.shop_item_group(item)));
drop policy if exists shop_item_fields_delete on public.shop_item_fields;
create policy shop_item_fields_delete on public.shop_item_fields for delete to authenticated
  using (public.can_manage_shop(public.shop_item_group(item)));

do $$
declare
  t text;
begin
  foreach t in array array['shop_rounds', 'shop_item_fields'] loop
    execute format('drop policy if exists guests_blocked on public.%I', t);
    execute format(
      'create policy guests_blocked on public.%I as restrictive for all to authenticated
         using (not (select public.is_guest())) with check (not (select public.is_guest()))', t);
    perform audit.attach_trigger_for_table('public', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Ordering
-- ---------------------------------------------------------------------
-- Stock orders only take stock items.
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
  if v_item.archived_at is not null or v_item.round is not null then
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

-- Whether a round takes orders right now.
create or replace function public.shop_round_accepts_orders(p_round public.shop_rounds)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_round.opened_at is not null and p_round.closed_at is null and p_round.closes_at > now();
$$;

-- Places or replaces the caller's order in a round. p_lines:
--   [{ "variant": uuid, "quantity": 1-99, "fields": { "<field id>": "value", ... } }, ...]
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
  v_field public.shop_item_fields;
  v_value text;
  v_fields jsonb;
  v_valid boolean;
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

    v_fields := '[]'::jsonb;
    for v_field in select * from public.shop_item_fields f where f.item = v_item.id order by f.position, f.id loop
      v_value := nullif(btrim(coalesce(v_line -> 'fields' ->> v_field.id::text, '')), '');
      if v_value is null then
        if v_field.required then
          raise exception 'shop: % is required', v_field.label using errcode = '22023', hint = 'shop_field_invalid';
        end if;
        continue;
      end if;
      if v_field.kind = 'number' and v_value ~ '^-?[0-9]{1,9}$' then
        v_valid := v_value::integer between coalesce(v_field.min_value, -999999999) and coalesce(v_field.max_value, 999999999);
      else
        v_valid := (v_field.kind = 'text' and char_length(v_value) <= coalesce(v_field.max_length, 100))
                or (v_field.kind = 'choice' and v_value = any (v_field.options));
      end if;
      if not v_valid then
        raise exception 'shop: invalid value for %', v_field.label using errcode = '22023', hint = 'shop_field_invalid';
      end if;
      v_fields := v_fields || jsonb_build_object('field', v_field.id, 'label', v_field.label, 'value', v_value);
    end loop;

    insert into public.shop_order_lines ("order", item, variant, item_name, variant_label, quantity, unit_price_cents, fields)
    values (v_order.id, v_item.id, v_variant.id, v_item.name,
            concat_ws(' · ', nullif(v_variant.value1, ''), nullif(v_variant.value2, '')),
            v_quantity, v_item.price_cents, v_fields);
  end loop;

  return v_order.id;
end;
$$;

revoke all on function public.shop_round_accepts_orders(public.shop_rounds) from public, anon;
grant execute on function public.shop_round_accepts_orders(public.shop_rounds) to authenticated, service_role;
revoke all on function public.shop_submit_round_order(uuid, jsonb) from public, anon;
grant execute on function public.shop_submit_round_order(uuid, jsonb) to authenticated;

-- A member cancels a stock order until it is paid or handed out, a round order also only until the
-- deadline; a manager cancels any order. Only stock orders give pieces back to stock.
create or replace function public.shop_cancel_order(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.shop_orders;
  v_round public.shop_rounds;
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
    if v_order.round is not null then
      select * into v_round from public.shop_rounds where id = v_order.round;
      if not public.shop_round_accepts_orders(v_round) then
        raise exception 'shop: round is closed' using errcode = '22023', hint = 'shop_round_closed';
      end if;
    end if;
  end if;
  if v_order.cancelled_at is not null then
    return;
  end if;

  if v_order.handed_out_at is null and v_order.round is null then
    update public.shop_item_variants v
       set stock = v.stock + l.quantity
      from public.shop_order_lines l
     where l."order" = p_order and l.variant = v.id;
  end if;

  update public.shop_orders set cancelled_at = now(), cancelled_by = auth.uid() where id = p_order;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Deadline: reminder and closing (every 15 minutes)
-- ---------------------------------------------------------------------
insert into notifications.notification_topics (topic, scope_type, description, default_enabled)
values ('shop.round.reminder', 'shop', 'Erinnerung: Sammelbestellung endet bald', true)
on conflict (topic) do nothing;

create or replace function public.shop_round_deadlines()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round public.shop_rounds;
  v_recipients uuid[];
begin
  for v_round in
    select * from public.shop_rounds r
     where public.shop_round_accepts_orders(r)
       and r.reminder_sent_at is null
       and r.closes_at <= now() + interval '24 hours'
     for update skip locked
  loop
    v_recipients := array(
      select gum."user"
        from public.group_user_mapping gum
       where gum."group" = v_round."group"
         and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole")
         and exists (select 1 from public.group_features gf where gf."group" = v_round."group" and gf.feature = 'shop')
         and not exists (select 1 from public.shop_orders o
                          where o.round = v_round.id and o."user" = gum."user" and o.cancelled_at is null)
    );

    perform notifications.notify_emit(
      v_recipients,
      'shop.round.reminder',
      'Sammelbestellung endet bald',
      v_round.name || ': Bestellschluss ' || to_char(v_round.closes_at at time zone 'Europe/Berlin', 'DD.MM. HH24:MI') || ' Uhr',
      jsonb_build_object('round', v_round.id, 'url', '/shop/rounds/' || v_round.id::text),
      'shop',
      v_round.id,
      'normal',
      'shop',
      v_round.id,
      'Group order ends soon',
      v_round.name || ': order deadline ' || to_char(v_round.closes_at at time zone 'Europe/Berlin', 'DD/MM HH24:MI')
    );

    update public.shop_rounds set reminder_sent_at = now() where id = v_round.id;
  end loop;

  update public.shop_rounds
     set closed_at = closes_at
   where opened_at is not null and closed_at is null and closes_at <= now();
end;
$$;

revoke all on function public.shop_round_deadlines() from public, anon, authenticated;
grant execute on function public.shop_round_deadlines() to service_role;

select cron.unschedule('shop_round_deadlines')
where exists (select 1 from cron.job where jobname = 'shop_round_deadlines');

select cron.schedule(
  'shop_round_deadlines',
  '*/15 * * * *',
  $$select public.shop_round_deadlines();$$
);
