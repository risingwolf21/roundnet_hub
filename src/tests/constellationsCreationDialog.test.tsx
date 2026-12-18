import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { op, supabaseMock } from './helpers/supabaseMock';

const repo = vi.hoisted(() => ({ reportScores: vi.fn(), fetchGamesForEvent: vi.fn() }));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/repository/GamesRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/repository/GamesRepository')>();
  return { ...actual, GamesRepository: { ...actual.GamesRepository, ...repo } };
});
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ selectMultipleUser: vi.fn(), open: vi.fn() }) }));

import { toast } from 'sonner';
import { displayName } from '@/features/events/dialogs/ConstellationsBoard';
import { ConstellationCreationDialog } from '@/features/events/dialogs/ConstellationsCreationDialog';
import { playersOfUsersFilter, userIdOfPlayer } from '@/repository/GamesRepository';
import type { EventsUserView, GamesTable } from '@/types/supabaseTypes';

const makePlayer = (overrides: Partial<GamesTable<'players'>>): GamesTable<'players'> =>
  ({
    player: 'player-id',
    linked_user_id: null,
    gender: 'm',
    ka_index: 0,
    rg_index: 100,
    pro_status: false,
    created_at: '',
    rg_avatar_url: null,
    rg_id: null,
    rg_link: null,
    effective_rating_cached: 1000,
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
  makePlayer({ player: 'u-1', linked_user_id: null, effective_rating_cached: 1111 }),
  makePlayer({ player: 'p-2', linked_user_id: 'u-2', effective_rating_cached: 1222 }),
  makePlayer({ player: 'p-3', linked_user_id: 'u-3', effective_rating_cached: 1000 }),
  makePlayer({ player: 'p-4', linked_user_id: 'u-4', effective_rating_cached: 1050 }),
  makePlayer({ player: 'p-5', linked_user_id: 'u-5', effective_rating_cached: 990 }),
];

const renderDialog = (users = USERS) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ConstellationCreationDialog payload={{ users, event: { id: 'event-1', title: 'Training' } as EventsUserView }} open onClose={vi.fn()} />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  supabaseMock.reset();
  supabaseMock.respond = (q) => (q.table === 'players' ? { data: PLAYERS, error: null } : { data: [], error: null });
  repo.reportScores.mockReset().mockResolvedValue({ data: 'match-id', error: null });
  repo.fetchGamesForEvent.mockReset().mockResolvedValue([]);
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

describe('displayName', () => {
  test('shows the full name up to 16 characters', () => {
    expect(displayName('Anna Meyer')).toBe('Anna Meyer');
    expect(displayName('Annabell Schmidt')).toBe('Annabell Schmidt');
    expect(displayName('  Tom  ')).toBe('Tom');
  });

  test('longer names keep the first name and the initial of the last name', () => {
    expect(displayName('Maximilian Weber')).toBe('Maximilian Weber');
    expect(displayName('Maximilian Webers')).toBe('Maximilian W.');
    expect(displayName('Lena van der Berg')).toBe('Lena v.');
    expect(displayName('Bartholomäusschmidt')).toBe('Bartholomäusschmidt');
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
    expect(section.getByText('1111')).toBeInTheDocument();
    expect(section.getByText('1222')).toBeInTheDocument();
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

  test('a planning adjustment changes the shown index for the draw only, saving sends the real one', async () => {
    renderDialog(USERS.slice(0, 4));

    fireEvent.click(await screen.findByRole('button', { name: 'Index von Alice Legacy für die Planung anpassen' }));
    // Only Alice gets a field.
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    const field = screen.getByRole('textbox', { name: 'Anpassung für Alice Legacy' });
    fireEvent.change(field, { target: { value: '−50' } });
    fireEvent.blur(field);

    const players = within(screen.getByText('Spieler · 4/4').closest('section') as HTMLElement);
    expect(players.getByText('1061')).toBeInTheDocument();
    expect(players.getByText(/Index angepasst/)).toBeInTheDocument();
    expect(players.getByText(/Index von 1 Spieler nur für die Auslosung angepasst/)).toBeInTheDocument();
    // Averages of the drawn match use the planning index: (1061 + 1222 + 1000 + 1050) / 4 = 1083.
    expect(screen.getByText(/Ø 1083/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    await waitFor(() => expect(repo.reportScores).toHaveBeenCalledTimes(1));
    const [{ team_a, team_b }] = repo.reportScores.mock.calls[0];
    const ratings = Object.fromEntries(
      [team_a, team_b].flatMap((t) => [[t.player_1, t.player_1_rating], [t.player_2, t.player_2_rating]])
    );
    expect(ratings['u-1']).toBe(1111);
  });

  test('resetting the adjustment brings back the real index', async () => {
    renderDialog(USERS.slice(0, 4));

    fireEvent.click(await screen.findByRole('button', { name: 'Index von Bob Linked für die Planung anpassen' }));
    const field = screen.getByRole('textbox', { name: 'Anpassung für Bob Linked' });
    fireEvent.change(field, { target: { value: '+30' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(await screen.findByText('1252')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Index von Bob Linked für die Planung anpassen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anpassung von Bob Linked zurücksetzen' }));
    expect(screen.queryByText('1252')).toBeNull();
    expect(screen.getByText('1222')).toBeInTheDocument();
    expect(screen.queryByText(/Index angepasst/)).toBeNull();
  });

  test('fixed opponents land on opposite teams of the same match', async () => {
    renderDialog(USERS.slice(0, 4));
    await screen.findByText('Spieler · 4/4');

    fireEvent.click(screen.getByRole('switch', { name: /Feste Gegner/ }));
    expect(screen.getByText('Wähle zwei Spieler, die immer gegeneinander spielen')).toBeInTheDocument();
    const pick = async (slot: number, name: string) => {
      fireEvent.click(screen.getAllByRole('combobox', { name: `Spieler ${slot}` }).at(-1)!);
      fireEvent.click(await screen.findByRole('option', { name }));
    };
    await pick(1, 'Alice Legacy');
    await pick(2, 'Bob Linked');
    fireEvent.click(screen.getByRole('button', { name: 'Gegner hinzufügen' }));

    expect(await screen.findByText('Alice Legacy gegen Bob Linked')).toBeInTheDocument();
    expect(screen.getByText('1 Paar spielt immer gegeneinander')).toBeInTheDocument();
    const match = within(screen.getByRole('list', { name: 'Spiele' })).getByRole('listitem');
    expect(within(match).getByText('Alice gegen Bob')).toBeInTheDocument();
    // Both have their one opponent now, so they are no longer offered.
    fireEvent.click(screen.getAllByRole('combobox', { name: 'Spieler 1' }).at(-1)!);
    await screen.findByRole('option', { name: 'Carla C' });
    expect(screen.queryByRole('option', { name: 'Alice Legacy' })).toBeNull();
  });

  test('loads saved games as a round, and who sat out plays in the next one', async () => {
    const p = (id: string) => ({ player: id, display_name: null });
    repo.fetchGamesForEvent.mockResolvedValue([
      { created_at: '2026-12-01T18:00:00Z', a_player_1: p('u-1'), a_player_2: p('p-2'), b_player_1: p('p-3'), b_player_2: p('p-4') },
    ]);
    renderDialog();

    expect(await screen.findByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Runde 2 speichern' })).toBeInTheDocument();
    const matches = screen.getByRole('list', { name: 'Spiele' });
    expect(within(matches).getByText('Eve E')).toBeInTheDocument();
  });

  test('guests who already played in this training come back into the list, attendees are not doubled', async () => {
    const p = (id: string, linked_user_id: string | null, display_name: string | null) =>
      makePlayer({ player: id, linked_user_id, display_name, effective_rating_cached: 1333, gender: 'w' });
    repo.fetchGamesForEvent.mockResolvedValue([
      { created_at: '2026-12-01T18:00:00Z', a_player_1: p('u-1', null, null), a_player_2: p('g-1', null, 'Gina Gast'), b_player_1: p('p-3', 'u-3', 'Carla C'), b_player_2: p('p-4', 'u-4', 'Dan D') },
    ]);
    renderDialog();

    const players = within((await screen.findByText('Spieler · 6/6')).closest('section') as HTMLElement);
    expect(players.getByText('Gina Gast')).toBeInTheDocument();
    expect(players.getByText('1333')).toBeInTheDocument();
    expect(players.getAllByText('Alice Legacy')).toHaveLength(1);
    expect(players.getByRole('button', { name: 'Gast hinzufügen' })).toBeInTheDocument();
  });

  test('a player without an index starts at the middle level and can get another one', async () => {
    supabaseMock.respond = (q) => {
      if (q.table !== 'players') return { data: [], error: null };
      // The start levels come from the community's RG indexes (25/50/75 %).
      if (op(q, 'not')) return { data: [1000, 1100, 1200, 1300, 1400].map((rg_index) => ({ rg_index })), error: null };
      return { data: PLAYERS.slice(1), error: null };
    };
    renderDialog(USERS.slice(0, 2));

    expect(await screen.findByText('1 Spieler hat noch keinen Index. Wähle die Spielstärke, sonst rechnen wir mit Mittel.')).toBeInTheDocument();
    const level = await screen.findByRole('combobox', { name: 'Spielstärke von Alice Legacy' });
    await waitFor(() => expect(level).toHaveTextContent('Mittel'));
  });
});
