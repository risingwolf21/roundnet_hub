import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
  profiles: {} as Record<string, unknown>,
  matches: [] as unknown[],
  ranking: null as unknown,
  trophies: [] as unknown[],
  openDialog: vi.fn(),
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/hooks/useIsOffline', () => ({ useIsOffline: () => false }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: state.openDialog }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' }, hasPerm: () => false }) }));
vi.mock('@/features/games/rankingAccess', () => ({ useCanSeeRanking: () => true }));
vi.mock('@/tanstack/user', () => ({
  useProfile: (id: string) => ({ data: state.profiles[id], isLoading: false, isError: false }),
}));
vi.mock('@/tanstack/challenge', () => ({
  useUserTrophies: () => ({ data: state.trophies, isLoading: false, isError: false }),
}));
vi.mock('@/tanstack/games', () => ({
  usePlayerMatches: () => ({ data: state.matches, isLoading: false }),
  usePlayerRankingEntry: () => ({ data: state.ranking, isLoading: false }),
  useRankedMatches: () => ({ data: 5 }),
}));

import { ProfileDialog } from '@/components/ProfileDialog';

const match = (teamA: string[], teamB: string[], winner_side: string | null, rated = true) => ({
  team_a_p1: teamA[0],
  team_a_p2: teamA[1],
  team_b_p1: teamB[0],
  team_b_p2: teamB[1],
  winner_side,
  rated,
});
const tile = (label: string) => screen.getByText(label).previousSibling;
const open = (userId: string) => render(<ProfileDialog open payload={{ userId }} onClose={vi.fn()} />);

beforeEach(() => {
  vi.clearAllMocks();
  state.profiles = {
    me: { displayName: 'Ich', player: { player: 'p-me' } },
    lena: { displayName: 'Lena', player: { player: 'p-lena', rg_id: 'LEN123', rg_index: 1500 } },
  };
  state.matches = [];
  state.ranking = null;
  state.trophies = [];
});

describe('ProfileDialog', () => {
  test('counts my wins, draws and losses in rated matches with the other player', () => {
    state.matches = [
      match(['p-me', 'p-lena'], ['x', 'y'], 'team_a'),
      match(['p-lena', 'x'], ['y', 'p-me'], 'team_b'),
      match(['p-lena', 'x'], ['y', 'p-me'], 'team_a'),
      match(['p-lena', 'x'], ['y', 'p-me'], 'draw'),
      match(['p-lena', 'x'], ['y', 'p-me'], 'team_b', false),
      match(['p-lena', 'x'], ['y', 'p-me'], null),
      match(['p-lena', 'x'], ['y', 'z'], 'team_a'),
    ];
    open('lena');
    expect(tile('Siege')).toHaveTextContent('2');
    expect(tile('Unentschieden')).toHaveTextContent('1');
    expect(tile('Niederlagen')).toHaveTextContent('1');
  });

  test('my own profile shows my win rate instead', () => {
    state.matches = [
      match(['p-me', 'a'], ['x', 'y'], 'team_a'),
      match(['p-me', 'a'], ['x', 'y'], 'team_a'),
      match(['p-me', 'a'], ['x', 'y'], 'team_b'),
    ];
    open('me');
    expect(tile('Gewinnrate')).toHaveTextContent('67%');
    expect(screen.queryByText('Siege')).not.toBeInTheDocument();
  });

  test('says how many matches are missing for a rank', () => {
    state.ranking = { ranked: false, matches_played: 3 };
    open('lena');
    expect(screen.getByText('Noch 2 Spiele bis zum Rang')).toBeInTheDocument();
  });

  test('a player who hides the index still shows the RG ID', () => {
    const lena = state.profiles.lena as { player: Record<string, unknown> };
    lena.player = { ...lena.player, hide_rating: true, pro_status: true };
    open('lena');
    expect(screen.getByText('Lena hält den Index privat.')).toBeInTheDocument();
    expect(screen.getByText('LEN123')).toBeInTheDocument();
    expect(screen.queryByText('1500')).not.toBeInTheDocument();
    expect(screen.queryByText('Pro')).not.toBeInTheDocument();
  });

  test('without any data it says so', () => {
    state.profiles.lena = { displayName: 'Lena', player: null };
    open('lena');
    expect(screen.getByText('Lena hat noch keine Statistiken.')).toBeInTheDocument();
  });

  test('a tap on the picture opens it large', () => {
    state.profiles.lena = { displayName: 'Lena', avatarUrl: 'https://example.com/lena.png', player: null };
    open('lena');
    fireEvent.click(screen.getByRole('button', { name: 'Profilbild von Lena groß anzeigen' }));
    expect(state.openDialog.mock.calls[0][1]).toMatchObject({ images: [{ url: 'https://example.com/lena.png' }] });
  });
});
