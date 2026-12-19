import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { supabaseMock } from './helpers/supabaseMock';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
const { repo } = vi.hoisted(() => ({ repo: { fetchUserMatches: vi.fn(), fetchGamesForEvent: vi.fn() } }));
vi.mock('@/repository/GamesRepository', () => ({ GamesRepository: repo }));

import { useEventMatches } from '@/tanstack/events';
import { useMatches } from '@/tanstack/games';

let client: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

/** postgres_changes bindings of the channel that is still open. */
const bindings = () => {
  const open = supabaseMock.channels.filter((c) => !supabaseMock.removedChannels.includes(c));
  return open.flatMap((c) => c.on.filter((args) => args[0] === 'postgres_changes').map((args) => args[1]));
};

beforeEach(() => {
  supabaseMock.reset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

// A saved score must only reload the people looking at that match, not every open games list in the club.
describe('live scores only follow the matches on screen', () => {
  test('event games tab: sets are filtered to the event matches', async () => {
    repo.fetchGamesForEvent.mockResolvedValue([{ id: 'm1' }, { id: 'm2' }]);
    renderHook(() => useEventMatches('e1'), { wrapper });

    await waitFor(() =>
      expect(bindings()).toContainEqual({ event: '*', schema: 'games', table: 'sets', filter: 'match=in.(m1,m2)' })
    );
    expect(bindings()).not.toContainEqual({ event: '*', schema: 'games', table: 'sets' });
  });

  test('event without matches: no sets binding at all', async () => {
    repo.fetchGamesForEvent.mockResolvedValue([]);
    const { result } = renderHook(() => useEventMatches('e1'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(bindings().filter((b) => (b as { table: string }).table === 'sets')).toEqual([]);
  });

  test('games list: sets are filtered to the 100 newest matches', async () => {
    const matches = Array.from({ length: 120 }, (_, i) => ({
      match_id: `m${i}`,
      created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    }));
    repo.fetchUserMatches.mockResolvedValue(matches);
    renderHook(() => useMatches(), { wrapper });

    await waitFor(() => expect(bindings().some((b) => (b as { table: string }).table === 'sets')).toBe(true));
    const sets = bindings().find((b) => (b as { table: string }).table === 'sets') as { filter: string };
    const ids = sets.filter.replace('match=in.(', '').replace(')', '').split(',');
    expect(ids).toHaveLength(100);
    expect(ids).toContain('m119');
    expect(ids).not.toContain('m0');
    // New matches (e.g. a published constellations round) still show up.
    expect(bindings()).toContainEqual({ event: '*', schema: 'games', table: 'match' });
  });
});
