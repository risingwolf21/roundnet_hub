-- Background edge functions need the vault secret EDGE_WORKER_SECRET (20261202100000_edge_worker_secret.sql).
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(5);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);
SELECT tests.create_supabase_user('ws_user', 'ws_user@ws-test.local');

SELECT is((SELECT length(decrypted_secret) FROM vault.decrypted_secrets WHERE name = 'EDGE_WORKER_SECRET'), 64,
  'the migration created a random worker secret');

SELECT tests.authenticate_as_service_role();
SELECT ok(public.is_worker_secret((SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'EDGE_WORKER_SECRET')),
  'service_role: the right secret is accepted');
SELECT ok(NOT public.is_worker_secret('wrong') AND NOT public.is_worker_secret(''),
  'service_role: a wrong or empty secret is refused');

SELECT tests.clear_authentication();
SELECT throws_ok($$ SELECT public.is_worker_secret('x') $$, '42501', NULL, 'anon cannot probe the secret');

SELECT tests.authenticate_as('ws_user');
SELECT throws_ok($$ SELECT public.is_worker_secret('x') $$, '42501', NULL, 'authenticated cannot probe the secret');

SELECT * FROM finish();
ROLLBACK;
