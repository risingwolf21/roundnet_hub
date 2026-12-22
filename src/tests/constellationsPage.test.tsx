import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const confirm = vi.hoisted(() => vi.fn());
const reportScores = vi.hoisted(() => vi.fn());
const deleteConstellationRound = vi.hoisted(() => vi.fn());
const openDialog = vi.hoisted(() => vi.fn());
const fetchGuestPlayers = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => <header /> }));
vi.mock('@/repository/GamesRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/repository/GamesRepository')>();
  return {
    ...actual,
    GamesRepository: { ...actual.GamesRepository, reportScores, deleteConstellationRound, fetchGuestPlayers },
  };
});
vi.mock('@/contexts/DialogsProvider', () => ({
  useDialogs: () => ({ selectMultipleUser: vi.fn(), confirm, open: openDialog }),
}));

import { toast } from 'sonner';
import ConstellationsPage from '@/features/constellations/ConstellationsPage';

const STORAGE_KEY = 'constellations.session';

/** Adds new guests as the guest sheet returns them (name, typed index, male). */
const addGuests = async (names: string[]) => {
  for (const name of names) {
    openDialog.mockResolvedValueOnce({
      id: `guest-${name}`,
      name,
      rating: 1180,
      gender: 'm',
      missing: true,
      guest: true,
      active: true,
      mustPlay: false,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gast hinzufügen' }));
    await screen.findAllByText(name);
  }
};

/** Saves round 1 and publishes it from the saved round's view. */
const saveAndPublish = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
  fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));
  fireEvent.click(screen.getByRole('button', { name: 'Runde 1 veröffentlichen' }));
};

beforeEach(() => {
  localStorage.clear();
  confirm.mockReset().mockResolvedValue(true);
  openDialog.mockReset();
  fetchGuestPlayers.mockReset().mockResolvedValue([]);
  reportScores.mockReset().mockResolvedValue({ data: 'match-id', error: null });
  deleteConstellationRound.mockReset().mockResolvedValue([]);
  vi.mocked(toast.error).mockReset();
  vi.mocked(toast.warning).mockReset();
});

describe('ConstellationsPage', () => {
  test('saving a round keeps it on this device without creating matches', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));

    expect(reportScores).not.toHaveBeenCalled();
    expect(screen.getByText(/noch nicht veröffentlicht/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds[0]).toMatchObject({
      rated: true,
      published: false,
    });
  });

  test('publishing a round asks first, then creates the matches without scores, guests included', async () => {
    const { unmount } = render(<ConstellationsPage />);
    expect(screen.getByText('Zu wenige Spieler')).toBeInTheDocument();

    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave', 'Emil']);
    expect(screen.getByText('Spieler · 5/5')).toBeInTheDocument();
    expect(screen.getByText('Netz 1')).toBeInTheDocument();
    expect(screen.getByText('Pausieren')).toBeInTheDocument();

    await saveAndPublish();
    await waitFor(() => expect(reportScores).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenCalledWith(
      'Runde 1 veröffentlichen?',
      expect.objectContaining({
        message: 'Erstellt 1 Spiel, die Spieler tragen danach ihre Ergebnisse ein. Die Spiele zählen für den Index.',
      })
    );
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Runde 1 veröffentlichen' })).toBeNull());
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.roster).toHaveLength(5);
    expect(stored.rounds).toHaveLength(1);
    expect(stored.rounds[0].published).toBe(true);
    const [{ event, rated, sets, team_a, team_b, player_names, player_genders, player_indexes }] =
      reportScores.mock.calls[0];
    expect(event).toBeUndefined();
    expect(rated).toBe(true);
    expect(sets).toEqual([]);
    const ids = [team_a.player_1, team_a.player_2, team_b.player_1, team_b.player_2];
    expect(new Set(ids).size).toBe(4);
    // New guests are created with the start index and gender picked in the guest sheet.
    expect(player_indexes).toEqual(Object.fromEntries(ids.map((id) => [id, 1180])));
    expect(player_genders).toEqual(Object.fromEntries(ids.map((id) => [id, 'm'])));
    expect(
      Object.values(player_names).every((name) => ['Anna', 'Ben', 'Cleo', 'Dave', 'Emil'].includes(name as string))
    ).toBe(true);

    unmount();
    render(<ConstellationsPage />);
    expect(screen.getByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Runde 2 speichern' })).toBeInTheDocument();
    // Who sat out in round 1 plays in round 2.
    const benched = stored.roster.find((p: { id: string }) => !stored.rounds[0].matches.flat(2).includes(p.id));
    expect(within(screen.getByRole('list', { name: 'Spiele' })).getByText(benched.name)).toBeInTheDocument();
  });

  test('a round whose matches all fail to publish stays unpublished', async () => {
    reportScores.mockRejectedValue(new Error('nope'));
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);

    await saveAndPublish();

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Runde 1 veröffentlichen' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds[0].published).toBe(false);
  });

  test('nothing is created when publishing is cancelled', async () => {
    confirm.mockResolvedValue(false);
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);

    await saveAndPublish();

    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(reportScores).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Runde 1 veröffentlichen' })).toBeInTheDocument();
  });

  test('an unpublished round is deleted on this device only', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 löschen' }));

    await waitFor(() => expect(screen.queryByRole('radio', { name: 'Runde 1 ✓' })).toBeNull());
    expect(deleteConstellationRound).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds).toEqual([]);
  });

  test('rounds stored before publishing existed count as published', () => {
    const match = [
      ['a', 'b'],
      ['c', 'd'],
    ];
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ roster: [], rounds: [[match]], names: { a: 'Anna', b: 'Ben', c: 'Cleo', d: 'Dave' } })
    );
    render(<ConstellationsPage />);

    fireEvent.click(screen.getByRole('radio', { name: 'Runde 1 ✓' }));

    expect(screen.getByText(/tragen ihre Ergebnisse unter/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Runde 1 veröffentlichen' })).toBeNull();
  });

  test('a published round can be deleted with its matches', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    await saveAndPublish();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Runde 1 veröffentlichen' })).toBeNull());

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
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    await saveAndPublish();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Runde 1 veröffentlichen' })).toBeNull());
    deleteConstellationRound.mockImplementation(async (_: string, round: unknown[]) => round);

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 löschen' }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('1 Spiel hat schon Ergebnisse und bleibt'));
    expect(screen.getByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds).toHaveLength(1);
  });

  test('limiting the nets plays fewer matches and benches the rest', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave', 'Emil', 'Fay', 'Gus', 'Hana', 'Ida', 'Jan']);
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
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    const team = within(screen.getByRole('list', { name: 'Spiele' })).getByRole('listitem').textContent;

    fireEvent.click(screen.getByRole('switch', { name: /Ohne Index-Wertung/ }));
    // The drawn round stays.
    expect(within(screen.getByRole('list', { name: 'Spiele' })).getByRole('listitem').textContent).toBe(team);
    await saveAndPublish();

    await waitFor(() => expect(reportScores).toHaveBeenCalled());
    expect(confirm.mock.calls[0][1].message).toContain('Die Spiele zählen nicht für den Index.');
    expect(reportScores.mock.calls[0][0].rated).toBe(false);
  });

  test('the index setting of a saved round can be changed until it is published', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));

    const unrated = screen.getByRole('switch', { name: /Ohne Index-Wertung/ });
    expect(unrated).not.toBeChecked();
    fireEvent.click(unrated);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds[0].rated).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 veröffentlichen' }));
    await waitFor(() => expect(reportScores).toHaveBeenCalled());
    expect(reportScores.mock.calls[0][0].rated).toBe(false);
    await waitFor(() => expect(screen.queryByRole('switch', { name: /Ohne Index-Wertung/ })).toBeNull());
  });

  test('the last unpublished round can be opened in the editor again', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave', 'Emil']);
    fireEvent.click(screen.getByRole('switch', { name: /Ohne Index-Wertung/ }));
    const games = () => within(screen.getByRole('list', { name: 'Spiele' })).getByRole('listitem').textContent;
    const drawn = games();
    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));

    fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));

    // Back to drawing round 1, with its game pinned and its index setting.
    expect(screen.queryByRole('radio', { name: 'Runde 1 ✓' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Runde 1 speichern' })).toBeInTheDocument();
    expect(games()).toBe(drawn?.replace('Netz 1', 'Netz 1fixiert'));
    expect(screen.getByRole('switch', { name: /Ohne Index-Wertung/ })).toBeChecked();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').rounds[0]).toMatchObject({
      rated: false,
      published: false,
    });
  });

  test('published rounds and earlier rounds cannot be edited', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);
    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    await screen.findByRole('radio', { name: 'Runde 1 ✓' });
    fireEvent.click(screen.getByRole('button', { name: 'Runde 2 speichern' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Runde 1 ✓' }));
    expect(screen.queryByRole('button', { name: 'Bearbeiten' })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Runde 2 ✓' }));
    fireEvent.click(screen.getByRole('button', { name: 'Runde 2 veröffentlichen' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Runde 2 veröffentlichen' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Bearbeiten' })).toBeNull();
  });

  test('a guest who is switched off can be removed', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben']);

    expect(screen.queryByRole('button', { name: 'Anna entfernen' })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Anna spielt mit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anna entfernen' }));

    expect(screen.getByText('Spieler · 1/1')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').roster.map((p: { name: string }) => p.name)).toEqual([
      'Ben',
    ]);
  });

  test('starting over removes all players and rounds after confirming', async () => {
    render(<ConstellationsPage />);
    await addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);

    fireEvent.click(screen.getByRole('button', { name: 'Neu starten' }));

    await waitFor(() => expect(screen.getByText('Spieler · 0/0')).toBeInTheDocument());
    expect(confirm).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({ roster: [], rounds: [], names: {} });
  });

  test('matches show full names, long ones as first name and initial', async () => {
    const player = (id: string, name: string) => ({
      id,
      name,
      rating: 1200,
      gender: 'm',
      missing: false,
      active: true,
      mustPlay: false,
    });
    const roster = [
      player('a', 'Anna Schmidt'),
      player('m', 'Maximilian Weber'),
      player('l', 'Lena van der Berg'),
      player('t', 'Tom'),
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ roster, rounds: [], names: {} }));
    render(<ConstellationsPage />);

    const matches = within(screen.getByRole('list', { name: 'Spiele' }));
    for (const name of ['Anna Schmidt', 'Maximilian Weber', 'Lena v.', 'Tom'])
      expect(matches.getByText(name)).toBeInTheDocument();
  });

  test('a changed index shows the real index struck through next to it', async () => {
    const roster = [
      {
        id: 'a',
        name: 'Anna Schmidt',
        rating: 1240,
        hubIndex: 1240,
        gender: 'w',
        missing: false,
        active: true,
        mustPlay: false,
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ roster, rounds: [], names: {} }));
    render(<ConstellationsPage />);
    expect(screen.queryByText('1240', { selector: 'del' })).toBeNull();

    const index = screen.getByRole('spinbutton', { name: 'Index von Anna Schmidt' });
    fireEvent.change(index, { target: { value: '1190' } });
    fireEvent.blur(index);

    expect(screen.getByText('1240', { selector: 'del' })).toBeInTheDocument();
  });
});
