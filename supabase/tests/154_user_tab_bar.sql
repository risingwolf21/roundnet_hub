-- 154_user_tab_bar.sql
-- public.user.tab_bar: empty by default, exactly three entries, changeable by the user themself only.
BEGIN;
SELECT plan(5);

SELECT tests.authenticate_as_service_role();

SELECT is(
  (SELECT tab_bar FROM public."user" WHERE id = tests.get_supabase_uid('user_1a')),
  NULL, 'a new profile uses the default tab bar');

SELECT throws_ok(
  $$ UPDATE public."user" SET tab_bar = '{shop}' WHERE id = tests.get_supabase_uid('user_1a') $$,
  '23514', NULL, 'the tab bar needs exactly three pages');

SELECT tests.authenticate_as('user_1a');

SELECT lives_ok(
  $$ UPDATE public."user" SET tab_bar = '{shop,notifications,account}' WHERE id = tests.get_supabase_uid('user_1a') $$,
  'a user can change their own tab bar');

-- RLS filters the row out: no error, no change.
UPDATE public."user" SET tab_bar = '{shop,notifications,account}' WHERE id = tests.get_supabase_uid('user_1b');

SELECT tests.authenticate_as_service_role();
SELECT is(
  (SELECT tab_bar FROM public."user" WHERE id = tests.get_supabase_uid('user_1a')),
  '{shop,notifications,account}'::text[], 'and it is saved');
SELECT is(
  (SELECT tab_bar FROM public."user" WHERE id = tests.get_supabase_uid('user_1b')),
  NULL, 'a user cannot change someone else''s tab bar');

SELECT * FROM finish();
ROLLBACK;
