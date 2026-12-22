import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { games, writes, dialogs, rights } = vi.hoisted(() => ({
  games: { matches: [] as unknown[], match: null as unknown, ranking: [] as unknown[], playerMatches: [] as unknown[] },
  writes: { deleteMatch: vi.fn() },
  dialogs: { open: vi.fn(), confirm: vi.fn(), userProfile: vi.fn() },
  rights: { perms: [] as string[], canSeeRanking: false },
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn(), withProfiler: (component: unknown) => component }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => dialogs }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me' }, hasPerm: (perm: string) => rights.perms.includes(perm) }),
}));
vi.mock('@/features/games/rankingAccess', () => ({ useCanSeeRanking: () => rights.canSeeRanking }));
vi.mock('@/features/games/ReportScore', () => ({ default: () => null }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/games', () => {
  const query = (data: unknown) => ({ data, isLoading: false, isFetching: false, error: null, refetch: vi.fn() });
  return {
    useMatches: () => query(games.matches),
    useMatch: () => query(games.match),
    useRanking: () => query(games.ranking),
    useRankedMatches: () => query(5),
    usePlayerMatches: () => query(games.playerMatches),
    // Like a real mutation, for callers with callbacks and for callers that await it.
    useDeleteMatch: () => ({
      isPending: false,
      mutate: (_: undefined, options: { onSuccess: () => void; onError: (error: Error) => void }) => {
        try {
          writes.deleteMatch();
          options.onSuccess();
        } catch (error) {
          options.onError(error as Error);
        }
      },
      mutateAsync: async () => writes.deleteMatch(),
    }),
  };
});

import { GameHistoryDialog } from '@/features/games/dialogs/GameHistoryDialog';
import { ReportSetsDialog } from '@/features/games/dialogs/ReportSetsDialog';
import GameList from '@/features/games/GameList';
import Leaderboard from '@/features/games/Leaderboard';
import MatchInformation from '@/features/games/MatchInformation';

const renderPages = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/matches" element={<GameList />} />
        <Route path="/matches/leaderboard" element={<Leaderboard />} />
        <Route path="/matches/:matchId" element={<MatchInformation />} />
      </Routes>
    </MemoryRouter>
  );

const row = (text: string) => screen.getByText(text).closest<HTMLElement>('[data-slot="item"]')!;

beforeEach(() => {
  vi.clearAllMocks();
  dialogs.confirm.mockResolvedValue(true);
  Object.assign(rights, { perms: [], canSeeRanking: false });
});

describe('the game list', () => {
  const listed = {
    created_at: '2026-03-05T10:00:00',
    set_scores: '21:15, 18:21, 15:9',
    rated: true,
    is_public: true,
    direction_a: 1,
    direction_b: -1,
  };

  beforeEach(() => {
    games.matches = [
      { ...listed, match_id: 'won', team_a_name: 'Meier/Ich', team_b_name: 'Verlierer', team_a_p1: 'me' },
      { ...listed, match_id: 'lost', team_a_name: 'Sieger', team_b_name: 'Huber/Ich', team_b_p2: 'me' },
      { ...listed, match_id: 'open', team_a_name: 'Ohne Score', team_b_name: 'X/Ich', team_b_p1: 'me', set_scores: '' },
      { ...listed, match_id: 'other', team_a_name: 'Fremde', team_b_name: 'Andere', rated: false, is_public: false },
    ];
  });

  test('marks own matches, the winner and the effect on the ranking', () => {
    renderPages('/matches');

    expect(within(row('Meier/Ich')).getByText('Du')).toBeInTheDocument();
    expect(screen.getByText('Meier/Ich').parentElement).toHaveClass('font-bold');
    expect(screen.getByText('Verlierer').parentElement).not.toHaveClass('font-bold');
    expect(
      within(row('Meier/Ich')).getByRole('img', { name: 'Dieses Spiel hat dich nach oben gebracht' })
    ).toBeInTheDocument();
    expect(
      within(row('Huber/Ich')).getByRole('img', { name: 'Dieses Spiel hat dich nach unten gebracht' })
    ).toBeInTheDocument();
    expect(within(row('Fremde')).queryByRole('img')).not.toBeInTheDocument();
    expect(within(row('Fremde')).getByText('Ungewertet')).toBeInTheDocument();
    expect(within(row('Fremde')).getByText('Privat')).toBeInTheDocument();
  });

  test('can be limited to own matches and to those without scores', async () => {
    renderPages('/matches');

    await userEvent.click(screen.getByRole('radio', { name: 'Meine' }));
    expect(screen.queryByText('Fremde')).not.toBeInTheDocument();
    expect(screen.getByText('Sieger')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: /Score fehlt/ }));
    expect(screen.queryByText('Sieger')).not.toBeInTheDocument();
    expect(within(row('Ohne Score')).getByText('Scores eintragen')).toBeInTheDocument();
  });

  test('says why it is empty', async () => {
    games.matches = [];
    renderPages('/matches');

    expect(screen.getByText(/Es gibt aktuell keine eingetragenen Spiele/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Meine' }));
    expect(screen.getByText('Du hast noch keine Spiele gespielt.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Score fehlt' }));
    expect(screen.getByText('Nichts offen')).toBeInTheDocument();
  });
});

describe('the match page', () => {
  const player = (id: string, name: string) => ({
    player: { player: `p-${id}`, linked_user_id: id },
    user: { id, name },
  });
  const set = (id: string, set_number: number, team_a_score: number, team_b_score: number) => ({
    id,
    set_number,
    team_a_score,
    team_b_score,
    type: 'normal',
    set_awarded: null,
  });

  beforeEach(() => {
    games.match = {
      id: 'm1',
      created_at: '2026-03-05T10:00:00',
      team_a_name: 'Wolf/Meier',
      team_b_name: 'Huber/Klein',
      rated: true,
      is_public: true,
      player_1a: player('me', 'Kim Wolf'),
      player_2a: player('u2', 'Alex Meier'),
      player_1b: player('u3', 'Sam Huber'),
      // A guest has a player, but no user.
      player_2b: { player: { player: 'guest', linked_user_id: null, display_name: 'Gast Klein' }, user: null },
      sets: [
        set('s2', 2, 15, 21),
        set('s1', 1, 21, 18),
        set('s3', 3, 15, 12),
        { ...set('spezi', 4, 0, 3), type: 'spezi', set_awarded: true },
      ],
      elo_history: [{ id: 'h1', user: 'p-me', direction: 1 }],
    };
  });

  test('shows the result, the sets in order and the spezi points', () => {
    renderPages('/matches/m1');

    expect(screen.getByLabelText('2 : 1')).toBeInTheDocument();
    expect(screen.getAllByRole('row').map((tableRow) => tableRow.textContent)).toEqual([
      'Satz 1Satz 2Satz 3',
      'Wolf/Meier211515',
      'Huber/Klein182112',
    ]);
    expect(screen.getByText('0 : 3')).toBeInTheDocument();
    expect(screen.getByText('Zugesprochen')).toBeInTheDocument();
    expect(screen.getByText('Gast Klein')).toBeInTheDocument();
    expect(screen.getByText('Du')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Wertung' })).not.toBeInTheDocument();
  });

  test('shows the effect on the ranking to people who may see it', () => {
    rights.canSeeRanking = true;
    renderPages('/matches/m1');

    expect(screen.getByRole('heading', { name: 'Wertung' })).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: 'Dieses Spiel hat dich nach oben gebracht' })).toHaveLength(1);
  });

  test('players need the right to change or delete their own match', () => {
    renderPages('/matches/m1');

    expect(screen.queryByRole('button', { name: 'Ergebnis bearbeiten' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Spiel löschen' })).not.toBeInTheDocument();
  });

  test('those rights only count for own matches; game admins may change every match', () => {
    const match = games.match as { player_1a: unknown };
    match.player_1a = player('u1', 'Chris Wolf');
    rights.perms = ['games.update.score', 'games.delete.own'];
    const { unmount } = renderPages('/matches/m1');
    expect(screen.queryByRole('button', { name: 'Ergebnis bearbeiten' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Spiel löschen' })).not.toBeInTheDocument();
    unmount();

    rights.perms = ['games.admin'];
    renderPages('/matches/m1');
    expect(screen.getByRole('button', { name: 'Ergebnis bearbeiten' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spiel löschen' })).toBeInTheDocument();
  });

  test('opens the score dialog with the sets', async () => {
    rights.perms = ['games.update.score'];
    renderPages('/matches/m1');

    await userEvent.click(screen.getByRole('button', { name: 'Ergebnis bearbeiten' }));

    expect(dialogs.open).toHaveBeenCalledWith(ReportSetsDialog, {
      matchId: 'm1',
      team_a_name: 'Wolf/Meier',
      team_b_name: 'Huber/Klein',
      sets: (games.match as { sets: unknown }).sets,
    });
  });

  test('deletes the match after a question and goes back to the list', async () => {
    games.matches = [];
    rights.perms = ['games.delete.own'];
    renderPages('/matches/m1');

    await userEvent.click(screen.getByRole('button', { name: 'Spiel löschen' }));

    expect(dialogs.confirm).toHaveBeenCalledOnce();
    expect(writes.deleteMatch).toHaveBeenCalledOnce();
    expect(await screen.findByText('Keine Spiele gefunden')).toBeInTheDocument();
  });

  test('stays on the page and shows the reason when deleting fails', async () => {
    rights.perms = ['games.delete.own'];
    writes.deleteMatch.mockImplementationOnce(() => {
      throw new Error('kaputt');
    });
    renderPages('/matches/m1');

    await userEvent.click(screen.getByRole('button', { name: 'Spiel löschen' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Spiel konnte nicht gelöscht werden.'))
    );
    expect(screen.getByLabelText('2 : 1')).toBeInTheDocument();
  });

  test('without scores there is no table, and a missing match says so', () => {
    games.match = { ...(games.match as object), sets: [] };
    const { unmount } = renderPages('/matches/m1');
    expect(screen.getByText('Noch keine Ergebnisse gemeldet.')).toBeInTheDocument();
    unmount();

    games.match = null;
    renderPages('/matches/m1');
    expect(screen.getByText('Spiel nicht gefunden')).toBeInTheDocument();
  });
});

describe('the leaderboard', () => {
  const entry = (position: number | null, name: string, changes: object = {}) => ({
    player_id: `p-${name}`,
    linked_user_id: `u-${name}`,
    name,
    category: 'open',
    ranked: position !== null,
    position,
    ranked_count: 4,
    matches_played: 7,
    tier: null,
    form: 0,
    ...changes,
  });

  beforeEach(() => {
    games.ranking = [
      entry(1, 'Eins', { tier: 5, form: 2 }),
      entry(2, 'Zwei'),
      entry(3, 'Drei'),
      entry(4, 'Vier', { linked_user_id: 'me' }),
      entry(null, 'Neu', { matches_played: 1 }),
      entry(1, 'Frau', { category: 'women' }),
    ];
  });

  test('shows the podium, the own rank, the others and provisional players', () => {
    renderPages('/matches/leaderboard');

    const podium = screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));
    expect(podium).toEqual(['2. Zwei', '1. Eins', '3. Drei']);
    expect(within(row('Dein Rang')).getByText('4')).toBeInTheDocument();
    expect(screen.getByText('von 4 platzierten Spielern')).toBeInTheDocument();
    expect(within(row('Vier')).getByText('Du')).toBeInTheDocument();
    expect(within(row('Neu')).getByText('1 Spiel')).toBeInTheDocument();
    expect(screen.getByText('Diamant')).toBeInTheDocument();
    expect(screen.queryByText('Frau')).not.toBeInTheDocument();
  });

  test('starts with the own category and can be switched', async () => {
    games.ranking = [entry(1, 'Eins'), entry(1, 'Frau', { category: 'women', linked_user_id: 'me' })];
    renderPages('/matches/leaderboard');

    expect(screen.getByText('Frau')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Open' }));
    expect(screen.getByText('Eins')).toBeInTheDocument();
    // The own rank belongs to the other category.
    expect(screen.queryByText('Dein Rang')).not.toBeInTheDocument();
    expect(screen.queryByText(/Du stehst noch nicht/)).not.toBeInTheDocument();
  });

  test('explains why someone has no rank', () => {
    games.ranking = [entry(null, 'Ich', { linked_user_id: 'me' })];
    const { unmount } = renderPages('/matches/leaderboard');
    expect(screen.getByText(/Du bist noch vorläufig. Ab 5 gewerteten Spielen/)).toBeInTheDocument();
    unmount();

    games.ranking = [entry(1, 'Eins')];
    renderPages('/matches/leaderboard');
    expect(screen.getByText(/Du stehst noch nicht in der Rangliste/)).toBeInTheDocument();
  });

  test('opens the games of a player', async () => {
    renderPages('/matches/leaderboard');

    await userEvent.click(screen.getByRole('button', { name: '1. Eins' }));
    expect(dialogs.open).toHaveBeenLastCalledWith(GameHistoryDialog, { player_id: 'p-Eins', name: 'Eins', rank: '#1' });
    await userEvent.click(screen.getByText('Neu'));
    expect(dialogs.open).toHaveBeenLastCalledWith(GameHistoryDialog, {
      player_id: 'p-Neu',
      name: 'Neu',
      rank: 'Vorläufig',
    });
  });
});

describe('the games of a player', () => {
  const renderDialog = (onClose = vi.fn()) =>
    render(
      <MemoryRouter>
        <GameHistoryDialog open onClose={onClose} payload={{ player_id: 'p1', name: 'Kim', rank: '#1' }} />
      </MemoryRouter>
    );

  test('show the winner and what the game did to this player', async () => {
    games.playerMatches = [
      {
        match_id: 'm1',
        team_a_name: 'Sieger',
        team_b_name: 'Kim/Alex',
        team_b_p2: 'p1',
        set_scores: '21:15,21:19',
        direction_a: 1,
        direction_b: -1,
      },
    ];
    const onClose = vi.fn();
    renderDialog(onClose);

    expect(screen.getByText('Sieger')).toHaveClass('font-bold');
    expect(screen.getByText('Kim/Alex')).not.toHaveClass('font-bold');
    expect(screen.getByText('19')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Dieses Spiel hat dich nach unten gebracht' })).toBeInTheDocument();
    await userEvent.click(row('Sieger'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  test('can be empty', () => {
    games.playerMatches = [];
    renderDialog();
    expect(screen.getByText('Keine Spiele')).toBeInTheDocument();
  });
});
