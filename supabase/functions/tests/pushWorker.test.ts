import { assertEquals } from '@std/assert';
import { failureReason } from '../push-worker/failureReason.ts';

Deno.test('only a device that is gone is dropped', () => {
  assertEquals([404, 410].map(failureReason), ['endpoint_gone', 'endpoint_gone']);
});

Deno.test('wrong keys on our side never drop a device', () => {
  assertEquals([400, 401, 403].map(failureReason), ['auth_failure', 'auth_failure', 'auth_failure']);
});

Deno.test('other failures are named for the retry', () => {
  assertEquals([429, 500, 599, 0, 302].map(failureReason), [
    'rate_limit',
    'server_error',
    'server_error',
    'unknown_error',
    'unknown_error',
  ]);
});
