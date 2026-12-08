-- 20261208120000_shop_prices: stock items ask for custom fields, a filled field adds its surcharge to
-- the unit price, the kind `code` takes capital letters and digits only, and a variant can have its
-- own price.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(12);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@shopfee.test')
FROM unnest(ARRAY['sf_member','sf_keeper']) n;

CREATE FUNCTION pg_temp.u(text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT tests.get_supabase_uid($1) $$;

\set shop    '00000000-0000-0000-0000-0000000016a1'
\set item    '00000000-0000-0000-0000-0000000016c1'
\set variant '00000000-0000-0000-0000-0000000016d1'
\set finit   '00000000-0000-0000-0000-0000000016e1'
\set dear    '00000000-0000-0000-0000-0000000016d2'

INSERT INTO public.event_group(id, name) VALUES (:'shop', 'SF Shop');
INSERT INTO public.group_features("group", feature) VALUES (:'shop', 'shop');
INSERT INTO public.group_user_mapping("user","group",role) VALUES
  (pg_temp.u('sf_member'), :'shop', 'user'),
  (pg_temp.u('sf_keeper'), :'shop', 'user');
INSERT INTO public.user_direct_grants("user", kind, key) VALUES (pg_temp.u('sf_keeper'), 'perm', 'shop.manage');

-- A) The keeper sells slippers from stock with optional initials for 3 € extra.
SELECT tests.authenticate_as('sf_keeper');
INSERT INTO public.shop_items(id, "group", name, price_cents, axis1) VALUES (:'item', :'shop', 'Adiletten', 3000, 'Größe');
INSERT INTO public.shop_item_variants(id, item, value1, stock) VALUES (:'variant', :'item', '42', 10);
SELECT lives_ok(
  format($$INSERT INTO public.shop_item_fields(id, item, label, kind, required, max_length, price_cents) VALUES (%L, %L, 'Initialen', 'code', false, 2, 300)$$, :'finit', :'item'),
  'a manager adds a paid optional code field to a stock item');
SELECT throws_ok(
  format($$INSERT INTO public.shop_item_fields(item, label, kind, price_cents) VALUES (%L, 'Teuer', 'text', -1)$$, :'item'),
  '23514', NULL, 'a surcharge cannot be negative');

-- B) Ordering.
SELECT tests.authenticate_as('sf_member');
SELECT public.shop_place_order(:'variant', 1) AS plain \gset
SELECT public.shop_place_order(:'variant', 2, jsonb_build_object(:'finit', 'yn')) AS initials \gset
SELECT is((SELECT unit_price_cents FROM public.shop_order_lines WHERE "order" = :'plain'), 3000, 'without initials the base price applies');
SELECT is((SELECT unit_price_cents FROM public.shop_order_lines WHERE "order" = :'initials'), 3300, 'with initials the surcharge is added per piece');
SELECT is((SELECT fields -> 0 ->> 'value' FROM public.shop_order_lines WHERE "order" = :'initials'), 'YN', 'code values are stored in capitals');
SELECT throws_ok(format($$SELECT public.shop_place_order(%L, 1, jsonb_build_object(%L, 'ABC'))$$, :'variant', :'finit'),
  '22023', 'shop: invalid value for Initialen', 'a code longer than max_length is refused');
SELECT throws_ok(format($$SELECT public.shop_place_order(%L, 1, jsonb_build_object(%L, 'Ä!'))$$, :'variant', :'finit'),
  '22023', 'shop: invalid value for Initialen', 'a code takes only letters A-Z and digits');
SELECT is((SELECT stock FROM public.shop_item_variants WHERE id = :'variant'), 7, 'refused orders take nothing from stock');

-- C) A variant with its own price: the order line takes it, plus the surcharge.
SELECT tests.authenticate_as('sf_keeper');
INSERT INTO public.shop_item_variants(id, item, value1, stock, price_cents) VALUES (:'dear', :'item', '43', 5, 3500);
SELECT throws_ok(format($$UPDATE public.shop_item_variants SET price_cents = -1 WHERE id = %L$$, :'dear'), '23514', NULL, 'a variant price cannot be negative');
SELECT tests.authenticate_as('sf_member');
SELECT public.shop_place_order(:'dear', 1, jsonb_build_object(:'finit', 'AB')) AS dear_order \gset
SELECT is((SELECT unit_price_cents FROM public.shop_order_lines WHERE "order" = :'dear_order'), 3800, 'the variant price replaces the item price');

-- D) A required field on a stock item must be filled.
SELECT tests.authenticate_as('sf_keeper');
UPDATE public.shop_item_fields SET required = true WHERE id = :'finit';
SELECT tests.authenticate_as('sf_member');
SELECT throws_ok(format($$SELECT public.shop_place_order(%L, 1)$$, :'variant'), '22023', 'shop: Initialen is required', 'a required field is enforced');

-- E) The helper is internal.
SELECT is(has_function_privilege('authenticated', 'public.shop_line_fields(uuid, jsonb)', 'EXECUTE'), false, 'shop_line_fields is not callable from the API');

SELECT * FROM finish();
ROLLBACK;
