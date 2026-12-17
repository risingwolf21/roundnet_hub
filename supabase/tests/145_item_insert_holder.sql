BEGIN;

SET LOCAL TIME ZONE 'UTC';
SELECT plan(4);

INSERT INTO public.permissions(name) VALUES ('items.manage') ON CONFLICT DO NOTHING;
INSERT INTO public.group_permissions("group","permission")
VALUES ('00000000-0000-0000-0000-000000000042','items.manage')
ON CONFLICT DO NOTHING;

-- A manager (user_1a, items.manage via group 42) creates an item for someone else.
SELECT tests.authenticate_as('user_1a');

SELECT lives_ok(
  $$ INSERT INTO public.items(id, name, color, current_holder)
     VALUES (1450, 'Ballsack Halle', '#16a34a', tests.get_supabase_uid('user_2a')) $$,
  'items.manage may create an item with another user as holder'
);

SELECT results_eq(
  $$ SELECT past_user, "current_user" FROM public.item_history WHERE key = 1450 $$,
  $$ VALUES (NULL::uuid, tests.get_supabase_uid('user_2a')) $$,
  'creating with a holder writes one history entry (nobody -> holder)'
);

SELECT lives_ok(
  $$ INSERT INTO public.items(id, name, color) VALUES (1451, 'Ohne Halter', '#16a34a') $$,
  'creating without a holder still works'
);

SELECT is(
  (SELECT count(*) FROM public.item_history WHERE key = 1451),
  0::bigint,
  'creating without a holder writes no history'
);

SELECT * FROM finish();
ROLLBACK;
