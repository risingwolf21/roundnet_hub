import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, test, vi } from 'vitest';
import { op, opNames, supabaseMock } from './helpers/supabaseMock';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));

import { useExpiredTrialGroupIds } from '@/tanstack/notifications';

// The notification list only loads the newest 100. A "trial expired" notification older than that must still
// mark its group (it decides what the join sheet says), so it is looked up on its own, without the limit.
describe('expired trials', () => {
  test('are looked up on their own, not taken from the newest 100 notifications', async () => {
    supabaseMock.reset();
    supabaseMock.respond = (q) =>
      op(q, 'eq')?.[0] === 'user' && q.ops.some(([o, args]) => o === 'eq' && args[1] === 'group.trial.expired')
        ? { data: [{ data: { group: 'g-old' } }, { data: null }], error: null }
        : { data: [], error: null };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useExpiredTrialGroupIds({ id: 'u1' } as User), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(['g-old']));
    const [query] = supabaseMock.queries;
    expect(query).toMatchObject({ schema: 'notifications', table: 'notifications' });
    expect(opNames(query)).not.toContain('limit');
  });
});
