import { queryClient } from '@/lib/queryClient';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { op, supabaseMock } from './helpers/supabaseMock';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/lib/queryClient', async () => ({
  queryClient: new (await import('@tanstack/react-query')).QueryClient(),
}));

import { gamesKeys, useCreateMatch, useDeleteMatch, useUpsertSetsToMatch } from '@/tanstack/games';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const listed = [
  { match_id: 'm1', set_scores: '21:15' },
  { match_id: 'm2', set_scores: '' },
];
const matchList = () => queryClient.getQueryData(gamesKeys.matches());

let finishRequest: (response: { data: unknown; error: unknown }) => void;

beforeEach(() => {
  supabaseMock.reset();
  supabaseMock.respond = () => new Promise((resolve) => (finishRequest = resolve));
  queryClient.setQueryData(gamesKeys.matches(), listed);
});

const newMatch = {
  sets: [
    { team_a_score: 21, team_b_score: 15 },
    { team_a_score: 18, team_b_score: 21 },
  ],
  team_a: { name: 'Wolf/Meier', player_1: 'p1', player_2: 'p2' },
  team_b: { name: 'Huber/Klein', player_1: 'p3', player_2: 'guest', player_2_level: 'basic' as const },
  rating_enabled: true,
  is_public: false,
  created_by: 'me',
  playerNamesMapping: { guest: 'Gast Klein' },
  event: 'event1',
};

describe('the match list changes before the server answers', () => {
  test('a new match is there with its scores, and gone again when saving fails', async () => {
    const { result } = renderHook(() => useCreateMatch(), { wrapper });

    result.current.mutate(newMatch);

    await waitFor(() => expect(matchList()).toHaveLength(3));
    expect((matchList() as unknown[])[2]).toMatchObject({
      team_a_name: 'Wolf/Meier',
      set_scores: '21:15, 18:21',
      rated: true,
      is_public: false,
    });
    await waitFor(() => expect(supabaseMock.queries).toHaveLength(1));
    expect(supabaseMock.queries[0]).toMatchObject({
      rpc: 'add_match_with_sets',
      args: {
        match_sets: newMatch.sets,
        player_1a: 'p1',
        player_1a_level: null,
        player_2b: 'guest',
        player_2b_level: 'basic',
        rated: true,
        is_public: false,
        created_by: 'me',
        event: 'event1',
        player_names: { guest: 'Gast Klein' },
        spezi_set: null,
      },
    });

    finishRequest({ data: null, error: new Error('nope') });
    await waitFor(() => expect(matchList()).toEqual(listed));
  });

  test('changed scores', async () => {
    const { result } = renderHook(() => useUpsertSetsToMatch('m2'), { wrapper });

    result.current.mutate({ sets: [{ id: 's1', team_a_score: 15, team_b_score: 9 } as MatchSet] });

    await waitFor(() => expect(matchList()).toEqual([listed[0], { match_id: 'm2', set_scores: '15:9' }]));
  });

  test('a deleted match', async () => {
    const { result } = renderHook(() => useDeleteMatch('m1'), { wrapper });

    result.current.mutate();

    await waitFor(() => expect(matchList()).toEqual([listed[1]]));
    await waitFor(() => expect(supabaseMock.queries).toHaveLength(1));
    expect(op(supabaseMock.queries[0], 'eq')).toEqual(['id', 'm1']);
  });
});
