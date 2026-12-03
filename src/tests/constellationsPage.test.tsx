import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const confirm = vi.hoisted(() => vi.fn());
const reportScores = vi.hoisted(() => vi.fn());
const deleteConstellationRound = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => <header /> }));
vi.mock('@/repository/GamesRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/repository/GamesRepository')>();
  return { ...actual, GamesRepository: { ...actual.GamesRepository, reportScores, deleteConstellationRound } };
});
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ selectMultipleUser: vi.fn(), confirm }) }));

import { toast } from 'sonner';
import ConstellationsPage from '@/features/constellations/ConstellationsPage';

const STORAGE_KEY = 'constellations.session';

const addGuests = (names: string[]) => {
  for (const name of names) {
    fireEvent.change(screen.getByRole('textbox', { name: 'Name eines Gasts' }), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: 'Gast hinzufügen' }));
  }
};

beforeEach(() => {
  localStorage.clear();
  confirm.mockReset().mockResolvedValue(true);
  reportScores.mockReset().mockResolvedValue({ data: 'match-id', error: null });
  deleteConstellationRound.mockReset().mockResolvedValue([]);
  vi.mocked(toast.error).mockReset();
  vi.mocked(toast.warning).mockReset();
});

describe('ConstellationsPage', () => {
  test('saving a round creates the match without scores, guests included', async () => {
    const { unmount } = render(<ConstellationsPage />);
    expect(screen.getByText('Zu wenige Spieler')).toBeInTheDocument();

    addGuests(['Anna', 'Ben', 'Cleo', 'Dave', 'Emil']);
    expect(screen.getByText('Spieler · 5/5')).toBeInTheDocument();
    expect(screen.getByText('Netz 1')).toBeInTheDocument();
    expect(screen.getByText('Pausieren')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    expect(await screen.findByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.roster).toHaveLength(5);
    expect(stored.rounds).toHaveLength(1);
    expect(reportScores).toHaveBeenCalledTimes(1);
    const [{ event, rated, sets, team_a, team_b, player_names }] = reportScores.mock.calls[0];
    expect(event).toBeUndefined();
    expect(rated).toBe(true);
    expect(sets).toEqual([]);
    const ids = [team_a.player_1, team_a.player_2, team_b.player_1, team_b.player_2];
    expect(new Set(ids).size).toBe(4);
    ids.forEach((id) => expect(id).toMatch(/^[0-9a-f-]{36}$/));
    expect(Object.values(player_names).every((name) => ['Anna', 'Ben', 'Cleo', 'Dave', 'Emil'].includes(name as string))).toBe(true);

    unmount();
    render(<ConstellationsPage />);
    expect(screen.getByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Runde 2 speichern' })).toBeInTheDocument();
    // Who sat out in round 1 plays in round 2.
    const benched = stored.roster.find((p: { id: string }) => !stored.rounds[0].flat(2).includes(p.id));
    expect(within(screen.getByRole('list', { name: 'Spiele' })).getByText(benched.name)).toBeInTheDocument();
  });

  test('a round whose matches all fail to save is not kept', async () => {
    reportScores.mockRejectedValue(new Error('nope'));
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Runde 1 speichern' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds).toEqual([]);
  });

  test('a saved round can be deleted with its matches', async () => {
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 löschen' }));

    await waitFor(() => expect(screen.queryByRole('radio', { name: 'Runde 1 ✓' })).toBeNull());
    const [userId, round] = deleteConstellationRound.mock.calls[0];
    expect(userId).toBe('me');
    expect(round).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Runde 1 speichern' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds).toEqual([]);
  });

  test('matches that already have scores stay in the round', async () => {
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));
    deleteConstellationRound.mockImplementation(async (_: string, round: unknown[]) => round);

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 löschen' }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('1 Spiel hat schon Ergebnisse und bleibt'));
    expect(screen.getByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds).toHaveLength(1);
  });

  test('limiting the nets plays fewer matches and benches the rest', () => {
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben', 'Cleo', 'Dave', 'Emil', 'Fay', 'Gus', 'Hana', 'Ida', 'Jan']);
    expect(screen.getByText('Netz 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: /Netze begrenzen/ }));
    expect(screen.getByRole('spinbutton', { name: 'Netze' })).toHaveValue(2);
    fireEvent.click(screen.getByRole('button', { name: 'Netze −' }));

    expect(screen.getByText('Netz 1')).toBeInTheDocument();
    expect(screen.queryByText('Netz 2')).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Spiele' })).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('spielen nächste Runde sicher')).toBeInTheDocument();
  });

  test('games of a round can be kept out of the index', async () => {
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    const team = within(screen.getByRole('list', { name: 'Spiele' })).getByRole('listitem').textContent;

    fireEvent.click(screen.getByRole('switch', { name: /Ohne Index-Wertung/ }));
    // The drawn round stays.
    expect(within(screen.getByRole('list', { name: 'Spiele' })).getByRole('listitem').textContent).toBe(team);
    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));

    await screen.findByRole('radio', { name: 'Runde 1 ✓' });
    expect(reportScores.mock.calls[0][0].rated).toBe(false);
  });

  test('a guest who is switched off can be removed', () => {
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben']);

    expect(screen.queryByRole('button', { name: 'Anna entfernen' })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Anna spielt mit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anna entfernen' }));

    expect(screen.getByText('Spieler · 1/1')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').roster.map((p: { name: string }) => p.name)).toEqual(['Ben']);
  });

  test('starting over removes all players and rounds after confirming', async () => {
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);

    fireEvent.click(screen.getByRole('button', { name: 'Neu starten' }));

    await waitFor(() => expect(screen.getByText('Spieler · 0/0')).toBeInTheDocument());
    expect(confirm).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({ roster: [], rounds: [], names: {} });
  });
});
