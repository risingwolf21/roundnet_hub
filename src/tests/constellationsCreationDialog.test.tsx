import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { op, supabaseMock } from './helpers/supabaseMock';

const repo = vi.hoisted(() => ({ reportScores: vi.fn(), fetchGamesForEvent: vi.fn(), fetchHubIndexes: vi.fn() }));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/repository/GamesRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/repository/GamesRepository')>();
  return { ...actual, GamesRepository: { ...actual.GamesRepository, ...repo } };
});
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ selectMultipleUser: vi.fn(), open: vi.fn() }) }));

import { toast } from 'sonner';
import { ConstellationCreationDialog } from '@/features/events/dialogs/ConstellationsCreationDialog';
import { playersOfUsersFilter, userIdOfPlayer } from '@/repository/GamesRepository';
import type { EventsUserView, GamesTable } from '@/types/supabaseTypes';

const makePlayer = (overrides: Partial<GamesTable<'players'>>): GamesTable<'players'> =>
  ({
    player: 'player-id',
    linked_user_id: null,
    gender: 'm',
    rg_index: 100,
    start_level: null,
    ranking_category: null,
    rg_fetch_error: null,
    pro_status: false,
    created_at: '',
    rg_avatar_url: null,
    rg_id: null,
    rg_link: null,
    hide_rating: false,
    display_name: null,
    matches_played: 0,
    ...overrides,
  }) as GamesTable<'players'>;

const USERS = [
  { id: 'u-1', name: 'Alice Legacy' },
  { id: 'u-2', name: 'Bob Linked' },
  { id: 'u-3', name: 'Carla C' },
  { id: 'u-4', name: 'Dan D' },
  { id: 'u-5', name: 'Eve E' },
];
const PLAYERS = [
  makePlayer({ player: 'u-1', linked_user_id: null }),
  makePlayer({ player: 'p-2', linked_user_id: 'u-2' }),
  makePlayer({ player: 'p-3', linked_user_id: 'u-3' }),
  makePlayer({ player: 'p-4', linked_user_id: 'u-4' }),
  makePlayer({ player: 'p-5', linked_user_id: 'u-5' }),
];
// Hub indexes come from games.hub_indexes (hidden from players, readable for constellations).
const HUB_INDEXES = new Map([
  ['u-1', 1111],
  ['p-2', 1222],
  ['p-3', 1000],
  ['p-4', 1050],
  ['p-5', 990],
  ['g-1', 1333],
]);

const renderDialog = (users = USERS) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ConstellationCreationDialog
        payload={{ users, event: { id: 'event-1', title: 'Training' } as EventsUserView }}
        open
        onClose={vi.fn()}
      />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  supabaseMock.reset();
  supabaseMock.respond = (q) => (q.table === 'players' ? { data: PLAYERS, error: null } : { data: [], error: null });
  repo.reportScores.mockReset().mockResolvedValue({ data: 'match-id', error: null });
  repo.fetchGamesForEvent.mockReset().mockResolvedValue([]);
  repo.fetchHubIndexes
    .mockReset()
    .mockImplementation(
      async (ids: string[]) => new Map(ids.filter((id) => HUB_INDEXES.has(id)).map((id) => [id, HUB_INDEXES.get(id)!]))
    );
  vi.mocked(toast.success).mockReset();
});

describe('userIdOfPlayer', () => {
  test('returns linked_user_id for new-style players', () => {
    expect(userIdOfPlayer(makePlayer({ player: 'p-2', linked_user_id: 'u-2' }))).toBe('u-2');
  });

  test('falls back to player for legacy players (player = user id)', () => {
    expect(userIdOfPlayer(makePlayer({ player: 'u-1', linked_user_id: null }))).toBe('u-1');
  });
});

describe('playersOfUsersFilter', () => {
  test('matches players by linked_user_id or (legacy) player id', () => {
    expect(playersOfUsersFilter(['a', 'b'])).toBe('linked_user_id.in.(a,b),player.in.(a,b)');
  });
});

describe('ConstellationCreationDialog', () => {
  test('loads players of legacy and linked users and shows their combined rating', async () => {
    renderDialog(USERS.slice(0, 2));

    const players = await screen.findByText('Spieler · 2/2');
    const [query] = supabaseMock.queries;
    expect(query.schema).toBe('games');
    expect(op(query, 'or')).toEqual(['linked_user_id.in.(u-1,u-2),player.in.(u-1,u-2)']);

    const section = within(players.closest('section') as HTMLElement);
    expect(section.getByText('Alice Legacy')).toBeInTheDocument();
    expect(section.getByRole('spinbutton', { name: 'Index von Alice Legacy' })).toHaveValue(1111);
    expect(section.getByRole('spinbutton', { name: 'Index von Bob Linked' })).toHaveValue(1222);
    expect(screen.getByText('Zu wenige Spieler')).toBeInTheDocument();
  });

  test('draws a match for five players, one sits out, and saves the round', async () => {
    renderDialog();

    expect(await screen.findByText('Netz 1')).toBeInTheDocument();
    expect(screen.queryByText('Netz 2')).toBeNull();
    expect(screen.getByText('Pausieren')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Runde 1 gespeichert'));
    expect(repo.reportScores).toHaveBeenCalledTimes(1);
    const [{ event, team_a, team_b }] = repo.reportScores.mock.calls[0];
    expect(event).toBe('event-1');
    expect(new Set([team_a.player_1, team_a.player_2, team_b.player_1, team_b.player_2]).size).toBe(4);
  });

  test('loads the games of the event only once', async () => {
    renderDialog();
    expect(await screen.findByText('Netz 1')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(repo.fetchGamesForEvent).toHaveBeenCalledTimes(1);
  });

  test('a failed live reload keeps the round being built on screen', async () => {
    renderDialog();
    expect(await screen.findByText('Netz 1')).toBeInTheDocument();

    const calls = repo.fetchGamesForEvent.mock.calls.length;
    repo.fetchGamesForEvent.mockRejectedValueOnce(new Error('offline'));
    const live = supabaseMock.channels.find((c) => c.name.startsWith('live:event-matches'))!;
    (live.on[0][2] as () => void)();

    await waitFor(() => expect(repo.fetchGamesForEvent).toHaveBeenCalledTimes(calls + 1));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Spielerdaten konnten nicht geladen werden')).toBeNull();
    expect(screen.getByText('Netz 1')).toBeInTheDocument();
  });

  test('loads saved games as a round, and who sat out plays in the next one', async () => {
    const p = (id: string) => ({ player: id, display_name: null });
    repo.fetchGamesForEvent.mockResolvedValue([
      {
        created_at: '2026-12-01T18:00:00Z',
        a_player_1: p('u-1'),
        a_player_2: p('p-2'),
        b_player_1: p('p-3'),
        b_player_2: p('p-4'),
      },
    ]);
    renderDialog();

    expect(await screen.findByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Runde 2 speichern' })).toBeInTheDocument();
    const matches = screen.getByRole('list', { name: 'Spiele' });
    expect(within(matches).getByText('Eve E')).toBeInTheDocument();
  });

  test('guests who already played in this training come back into the list, attendees are not doubled', async () => {
    const p = (id: string, linked_user_id: string | null, display_name: string | null) =>
      makePlayer({ player: id, linked_user_id, display_name, gender: 'w' });
    repo.fetchGamesForEvent.mockResolvedValue([
      {
        created_at: '2026-12-01T18:00:00Z',
        a_player_1: p('u-1', null, null),
        a_player_2: p('g-1', null, 'Gina Gast'),
        b_player_1: p('p-3', 'u-3', 'Carla C'),
        b_player_2: p('p-4', 'u-4', 'Dan D'),
      },
    ]);
    renderDialog();

    const players = within((await screen.findByText('Spieler · 6/6')).closest('section') as HTMLElement);
    expect(players.getByText('Gina Gast')).toBeInTheDocument();
    expect(players.getByRole('spinbutton', { name: 'Index von Gina Gast' })).toHaveValue(1333);
    expect(players.getAllByText('Alice Legacy')).toHaveLength(1);
    expect(players.getByRole('button', { name: 'Gast hinzufügen' })).toBeInTheDocument();
  });

  test('a player without an index starts at 1200 and the trainer can type another number', async () => {
    supabaseMock.respond = (q) =>
      q.table === 'players' ? { data: PLAYERS.slice(1), error: null } : { data: [], error: null };
    renderDialog(USERS.slice(0, 2));

    expect(
      await screen.findByText('1 Spieler hat noch keinen Index und startet mit 1200. Trag eine passende Zahl ein.')
    ).toBeInTheDocument();
    const index = screen.getByRole('spinbutton', { name: 'Index von Alice Legacy' });
    expect(index).toHaveValue(1200);
    fireEvent.change(index, { target: { value: '1450' } });
    fireEvent.blur(index);
    await waitFor(() => expect(index).toHaveValue(1450));
    // A number outside 0 to 3000 is not taken over.
    fireEvent.change(index, { target: { value: '9999' } });
    expect(index).toHaveAttribute('aria-invalid', 'true');
    fireEvent.blur(index);
    expect(index).toHaveValue(1450);
  });
});
