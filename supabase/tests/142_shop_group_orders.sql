-- 20261207190000_shop_group_orders: order rounds with a deadline, custom fields per piece, the
-- reminder push and closing at the deadline.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(31);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

SELECT tests.create_supabase_user(n, n || '@shopround.test')
FROM unnest(ARRAY['sr_member','sr_other','sr_keeper','sr_trial']) n;

CREATE FUNCTION pg_temp.u(text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT tests.get_supabase_uid($1) $$;

\set shop    '00000000-0000-0000-0000-0000000015a1'
\set round   '00000000-0000-0000-0000-0000000015b1'
\set draft   '00000000-0000-0000-0000-0000000015b2'
\set item    '00000000-0000-0000-0000-0000000015c1'
\set variant '00000000-0000-0000-0000-0000000015d1'
\set fname   '00000000-0000-0000-0000-0000000015e1'
\set fnumber '00000000-0000-0000-0000-0000000015e2'
\set fsleeve '00000000-0000-0000-0000-0000000015e3'

INSERT INTO public.event_group(id, name) VALUES (:'shop', 'SR Shop');
INSERT INTO public.group_features("group", feature) VALUES (:'shop', 'shop');
INSERT INTO public.group_user_mapping("user","group",role) VALUES
  (pg_temp.u('sr_member'), :'shop', 'user'),
  (pg_temp.u('sr_other'),  :'shop', 'user'),
  (pg_temp.u('sr_keeper'), :'shop', 'user'),
  (pg_temp.u('sr_trial'),  :'shop', 'trial');
INSERT INTO public.user_direct_grants("user", kind, key) VALUES (pg_temp.u('sr_keeper'), 'perm', 'shop.manage');

-- A) The keeper sets up a draft round with a jersey that asks for name, number and sleeves.
SELECT tests.authenticate_as('sr_keeper');
INSERT INTO public.shop_rounds(id, "group", name, closes_at) VALUES
  (:'round', :'shop', 'Trikots 2027', now() + interval '3 days'),
  (:'draft', :'shop', 'Entwurf', now() + interval '3 days');
INSERT INTO public.shop_items(id, "group", name, price_cents, axis1, round)
VALUES (:'item', :'shop', 'Trikot', 4000, 'Größe', :'round');
INSERT INTO public.shop_item_variants(id, item, value1) VALUES (:'variant', :'item', 'M');
INSERT INTO public.shop_item_fields(id, item, label, kind, required, max_length, min_value, max_value, options, position) VALUES
  (:'fname',   :'item', 'Name',   'text',   true,  10,   null, null, '{}', 0),
  (:'fnumber', :'item', 'Nummer', 'number', true,  null, 0,    99,   '{}', 1),
  (:'fsleeve', :'item', 'Ärmel',  'choice', false, null, null, null, '{kurz,lang}', 2);
SELECT is((SELECT count(*)::int FROM public.shop_item_fields WHERE item = :'item'), 3, 'keeper adds custom fields');

-- B) Members don't see a draft.
SELECT tests.authenticate_as('sr_member');
SELECT is((SELECT count(*)::int FROM public.shop_rounds), 0, 'drafts are hidden from members');
SELECT is((SELECT count(*)::int FROM public.shop_items), 0, 'and so are their items');
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, '[]')$$, :'round'), '22023', 'shop: round not found', 'no orders in a draft');
SELECT throws_ok($$INSERT INTO public.shop_rounds("group", name, closes_at) VALUES ('00000000-0000-0000-0000-0000000015a1', 'X', now())$$,
  '42501', NULL, 'members cannot create rounds');

-- C) The keeper opens it.
SELECT tests.authenticate_as('sr_keeper');
UPDATE public.shop_rounds SET opened_at = now() WHERE id = :'round';
SELECT tests.authenticate_as('sr_member');
SELECT is((SELECT count(*)::int FROM public.shop_rounds), 1, 'members see the opened round');
SELECT is((SELECT count(*)::int FROM public.shop_items WHERE round = :'round'), 1, 'and its items');

-- D) Field rules.
CREATE FUNCTION pg_temp.line(p_name text, p_number text, p_sleeve text DEFAULT NULL, p_quantity int DEFAULT 1) RETURNS jsonb
LANGUAGE sql AS $$
  SELECT jsonb_build_array(jsonb_build_object(
    'variant', '00000000-0000-0000-0000-0000000015d1', 'quantity', p_quantity,
    'fields', jsonb_strip_nulls(jsonb_build_object(
      '00000000-0000-0000-0000-0000000015e1', p_name,
      '00000000-0000-0000-0000-0000000015e2', p_number,
      '00000000-0000-0000-0000-0000000015e3', p_sleeve))))
$$;
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line(null, '7')), '22023', 'shop: Name is required', 'required field missing');
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('   ', '7')), '22023', 'shop: Name is required', 'blank counts as missing');
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('Viel zu lang', '7')), '22023', 'shop: invalid value for Name', 'text too long');
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('Karl', '100')), '22023', 'shop: invalid value for Nummer', 'number out of range');
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('Karl', 'zehn')), '22023', 'shop: invalid value for Nummer', 'number must be a number');
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('Karl', '7', 'ohne')), '22023', 'shop: invalid value for Ärmel', 'choice outside the options');
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, '[]')$$, :'round'), '22023', NULL, 'an empty cart is refused');
SELECT throws_ok(format($$SELECT public.shop_place_order(%L, 1)$$, :'variant'), '22023', 'shop: item not found', 'round items cannot be bought from stock');

-- E) A valid order copies the field labels; submitting again replaces the lines.
SELECT lives_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('Karl', '7', 'lang')), 'member orders');
SELECT is((SELECT fields FROM public.shop_order_lines),
  jsonb_build_array(
    jsonb_build_object('field', :'fname', 'label', 'Name', 'value', 'Karl'),
    jsonb_build_object('field', :'fnumber', 'label', 'Nummer', 'value', '7'),
    jsonb_build_object('field', :'fsleeve', 'label', 'Ärmel', 'value', 'lang')),
  'field values are stored with their labels');
SELECT lives_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('Karl', '7', null, 3)), 'member changes the order');
SELECT is((SELECT count(*)::int || ' ' || sum(quantity) FROM public.shop_order_lines), '1 3', 'lines are replaced');
SELECT is((SELECT count(*)::int FROM public.shop_orders), 1, 'still one order per round');
SELECT is((SELECT stock FROM public.shop_item_variants WHERE id = :'variant'), 0, 'round orders do not touch stock');

-- F) Cancel and order again while the round is open.
SELECT lives_ok(format($$SELECT public.shop_cancel_order(%L)$$, (SELECT id FROM public.shop_orders)), 'member cancels');
SELECT lives_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('Karl', '7')), 'and orders again');
SELECT is((SELECT cancelled_at FROM public.shop_orders), NULL, 'which revives the order');

-- G) Trials cannot order; other members don't see the order.
SELECT tests.authenticate_as('sr_trial');
SELECT throws_ok(format($$SELECT public.shop_submit_round_order(%L, %L)$$, :'round', pg_temp.line('Tom', '1')), '42501', NULL, 'trials cannot order');
SELECT tests.authenticate_as('sr_other');
SELECT is((SELECT count(*)::int FROM public.shop_orders), 0, 'members only see their own orders');

-- H) 24 hours before the deadline, members without an order get a reminder; then the round closes.
RESET ROLE;
UPDATE public.shop_rounds SET closes_at = now() + interval '2 hours' WHERE id = :'round';
SELECT public.shop_round_deadlines();
SELECT is(
  (SELECT array_agg("user" ORDER BY "user") FROM notifications.notifications WHERE topic = 'shop.round.reminder'),
  (SELECT array_agg(x ORDER BY x) FROM unnest(ARRAY[pg_temp.u('sr_other'), pg_temp.u('sr_keeper')]) x),
  'reminder goes to members without an order');
SELECT public.shop_round_deadlines();
SELECT is((SELECT count(*)::int FROM notifications.notifications WHERE topic = 'shop.round.reminder'), 2, 'only once');
UPDATE public.shop_rounds SET closes_at = now() - interval '1 minute' WHERE id = :'round';
SELECT public.shop_round_deadlines();
SELECT isnt((SELECT closed_at FROM public.shop_rounds WHERE id = :'round'), NULL, 'the round closes at the deadline');

SELECT tests.authenticate_as('sr_member');
SELECT throws_ok(format($$SELECT public.shop_cancel_order(%L)$$, (SELECT id FROM public.shop_orders)), '22023', 'shop: round is closed', 'no cancelling after the deadline');

-- I) Only drafts can be deleted.
SELECT tests.authenticate_as('sr_keeper');
DELETE FROM public.shop_rounds WHERE true;
SELECT is((SELECT array_agg(name) FROM public.shop_rounds), ARRAY['Trikots 2027'], 'the draft is deleted, the opened round stays');

SELECT * FROM finish();
ROLLBACK;
