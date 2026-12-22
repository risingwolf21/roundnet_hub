import { beforeEach, describe, expect, test, vi } from 'vitest';

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock('@sentry/react', () => ({ captureException }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('idb-keyval', () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => {}),
  del: vi.fn(async () => {}),
}));

import { queryClient } from '@/lib/queryClient';

describe('queryClient error reporting', () => {
  beforeEach(() => captureException.mockReset());

  // Hooks in src/tanstack must not report on their own: the global MutationCache already does.
  test('a failed mutation is reported to Sentry exactly once', async () => {
    const error = new Error('boom');
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationFn: async () => {
        throw error;
      },
      onError: () => {},
    });

    await expect(mutation.execute(undefined)).rejects.toBe(error);

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0][0]).toBe(error);
  });
});
