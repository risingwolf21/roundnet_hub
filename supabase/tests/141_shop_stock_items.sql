-- 20261207170000_shop_stock_items: members of a group with the feature `shop` order stock items;
-- stock is reserved in the same call, managers (group admin or shop.manage) run items and orders.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(24);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@shop.test')
FROM unnest(ARRAY['sh_member','sh_other','sh_admin','sh_keeper','sh_trial','sh_stranger']) n;

CREATE FUNCTION pg_temp.u(text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT tests.get_supabase_uid($1) $$;

\set shop    '00000000-0000-0000-0000-0000000014a1'
\set noshop  '00000000-0000-0000-0000-0000000014a2'

INSERT INTO public.event_group(id, name) VALUES (:'shop', 'SH Shop'), (:'noshop', 'SH No shop');
INSERT INTO public.group_features("group", feature) VALUES (:'shop', 'shop');

INSERT INTO public.group_user_mapping("user","group",role) VALUES
  (pg_temp.u('sh_member'), :'shop', 'user'),
  (pg_temp.u('sh_other'),  :'shop', 'user'),
  (pg_temp.u('sh_admin'),  :'shop', 'admin'),
  (pg_temp.u('sh_keeper'), :'shop', 'user'),
  (pg_temp.u('sh_trial'),  :'shop', 'trial'),
  (pg_temp.u('sh_member'), :'noshop', 'user');

INSERT INTO public.user_direct_grants("user", kind, key) VALUES (pg_temp.u('sh_keeper'), 'perm', 'shop.manage');

-- A) The keeper (shop.manage) creates an item with two variants.
SELECT tests.authenticate_as('sh_keeper');
SELECT is((SELECT can_manage FROM public.shop_my_groups() WHERE "group" = :'shop'::uuid), true, 'shop.manage holder runs the shop');
INSERT INTO public.shop_items(id, "group", name, price_cents, axis1)
VALUES ('00000000-0000-0000-0000-0000000014b1', :'shop', 'Trikot', 3500, 'Größe');
INSERT INTO public.shop_item_variants(id, item, value1, stock) VALUES
  ('00000000-0000-0000-0000-0000000014c1', '00000000-0000-0000-0000-0000000014b1', 'M', 2),
  ('00000000-0000-0000-0000-0000000014c2', '00000000-0000-0000-0000-0000000014b1', 'L', 0);
SELECT is((SELECT count(*)::int FROM public.shop_item_variants WHERE item = '00000000-0000-0000-0000-0000000014b1'), 2, 'keeper adds variants');
SELECT throws_ok(
  format($$INSERT INTO public.shop_items("group", name, price_cents) VALUES (%L, 'X', 1)$$, :'noshop'),
  '42501', NULL, 'keeper cannot add items to a group they are not in');

-- B) A member sees the shop but cannot change it.
SELECT tests.authenticate_as('sh_member');
SELECT is((SELECT can_manage FROM public.shop_my_groups() WHERE "group" = :'shop'::uuid), false, 'member sees the shop without managing it');
SELECT is((SELECT count(*)::int FROM public.shop_my_groups() WHERE "group" = :'noshop'::uuid), 0, 'groups without the feature have no shop');
SELECT is((SELECT count(*)::int FROM public.shop_items), 1, 'member sees the item');
SELECT lives_ok($$UPDATE public.shop_items SET price_cents = 1 WHERE true$$, 'update runs');
RESET ROLE;
SELECT is((SELECT price_cents FROM public.shop_items WHERE id = '00000000-0000-0000-0000-0000000014b1'), 3500, 'but changes nothing for a member');
SELECT tests.authenticate_as('sh_member');
SELECT throws_ok($$INSERT INTO public.shop_orders("group") VALUES ('00000000-0000-0000-0000-0000000014a1')$$, '42501', NULL, 'no direct order writes');

-- C) Ordering reserves stock and copies the price.
SELECT lives_ok($$SELECT public.shop_place_order('00000000-0000-0000-0000-0000000014c1', 2)$$, 'member orders the last two M');
SELECT is((SELECT stock FROM public.shop_item_variants WHERE id = '00000000-0000-0000-0000-0000000014c1'), 0, 'stock is reserved');
SELECT is((SELECT unit_price_cents || ' ' || variant_label FROM public.shop_order_lines), '3500 M', 'price and variant are copied into the line');
SELECT throws_ok($$SELECT public.shop_place_order('00000000-0000-0000-0000-0000000014c1', 1)$$, '22023', 'shop: out of stock', 'sold out variant refuses');
SELECT throws_ok($$SELECT public.shop_place_order('00000000-0000-0000-0000-0000000014c2', 0)$$, '22023', NULL, 'quantity must be positive');

-- D) Others: trials and strangers cannot order, other members don't see the order.
SELECT tests.authenticate_as('sh_trial');
SELECT is((SELECT count(*)::int FROM public.shop_items), 0, 'trial members do not see the shop');
SELECT throws_ok($$SELECT public.shop_place_order('00000000-0000-0000-0000-0000000014c2', 1)$$, '42501', NULL, 'nor order');
SELECT tests.authenticate_as('sh_other');
SELECT is((SELECT count(*)::int FROM public.shop_orders), 0, 'members only see their own orders');

-- E) The group admin marks it paid; the member can no longer cancel; the admin can.
SELECT tests.authenticate_as('sh_admin');
SELECT is((SELECT count(*)::int FROM public.shop_orders), 1, 'group admin sees every order');
SELECT lives_ok(format($$SELECT public.shop_set_order_status(%L, p_paid => true)$$, (SELECT id FROM public.shop_orders LIMIT 1)), 'admin marks it paid');
SELECT tests.authenticate_as('sh_member');
SELECT throws_ok(format($$SELECT public.shop_cancel_order(%L)$$, (SELECT id FROM public.shop_orders LIMIT 1)), '22023', NULL, 'member cannot cancel a paid order');
SELECT throws_ok(format($$SELECT public.shop_set_order_status(%L, p_handed_out => true)$$, (SELECT id FROM public.shop_orders LIMIT 1)), '42501', NULL, 'member cannot tick handed out');
SELECT tests.authenticate_as('sh_admin');
SELECT lives_ok(format($$SELECT public.shop_cancel_order(%L)$$, (SELECT id FROM public.shop_orders LIMIT 1)), 'admin cancels it');
SELECT is((SELECT stock FROM public.shop_item_variants WHERE id = '00000000-0000-0000-0000-0000000014c1'), 2, 'cancelling puts the pieces back');
SELECT throws_ok(format($$SELECT public.shop_set_order_status(%L, p_paid => false)$$, (SELECT id FROM public.shop_orders LIMIT 1)), '22023', NULL, 'a cancelled order keeps its status');

SELECT * FROM finish();
ROLLBACK;
