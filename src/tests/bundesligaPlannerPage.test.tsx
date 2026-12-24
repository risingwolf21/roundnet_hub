import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { ScrapedPlayer } from '@/features/bundesliga/repository';
import type { PlannerLeagueData, PlannerTeam } from '@/features/bundesliga/useBundesliga';

const { state } = vi.hoisted(() => ({
  state: {
    rgId: null as string | null,
    league: null as unknown,
    leagueFailed: false,
    rosters: {} as Record<string, unknown[]>,
    published: null as unknown,
    isCaptain: true,
    publish: vi.fn(),
  },
}));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: ({ title }: { title?: string }) => <header>{title}</header> }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'u1' }, hasPerm: () => state.isCaptain, hasFeat: () => true }),
}));
vi.mock('@/tanstack/user', () => ({ useProfile: () => ({ data: { player: { rg_id: state.rgId } } }) }));
vi.mock('@/features/bundesliga/useBundesliga', () => ({
  useLeagueData: () => ({
    data: state.leagueFailed ? undefined : state.league,
    isLoading: false,
    isError: state.leagueFailed,
    error: state.leagueFailed ? new Error('kein Netz') : null,
  }),
  useRosters: () => ({ data: state.rosters, isLoading: false }),
  usePublishedLineup: () => ({ data: state.published, isLoading: false }),
  usePublishLineup: () => ({ mutate: state.publish, isPending: false }),
}));

import BundesligaPlannerPage from '@/features/bundesliga/BundesligaPlannerPage';

const team = (teamId: string, name: string): PlannerTeam => ({
  teamId,
  teamVersionId: `v${teamId}`,
  name,
  logoUrl: null,
  rgxTotal: 11640,
});
const player = (id: string, name: string, gender: ScrapedPlayer['gender'], rgIndex: number): ScrapedPlayer => ({
  id,
  name,
  gender,
  rgIndex,
  avatarUrl: null,
  pro: false,
});

const teams = [team('1', 'KA-Boom'), team('2', 'Heidelberg'), team('3', 'MRC I'), team('4', 'Köln')];
const league: PlannerLeagueData = {
  leagueDbId: 5,
  leagueName: '1. Bundesliga',
  leagues: [
    { id: '2613', name: '1. Bundesliga' },
    { id: '2614', name: '2. Bundesliga' },
  ],
  teams,
  matchDays: [
    {
      id: 'g3',
      md: '3',
      name: 'Gruppe J',
      date: '2026-12-05',
      city: 'München',
      teams: teams.slice(0, 3).map(({ teamId, teamVersionId, name }) => ({ teamId, teamVersionId, name })),
    },
  ],
};

const pickOwnTeam = async (name: string) => {
  await userEvent.type(screen.getByRole('searchbox', { name: 'Mein Team' }), name);
  await userEvent.click(screen.getByRole('button', { name: new RegExp(name) }));
};
const storedPlan = () => JSON.parse(localStorage.getItem('bundesliga-planner-v1')!);

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  state.rgId = null;
  state.league = league;
  state.leagueFailed = false;
  state.published = null;
  state.isCaptain = true;
  state.rosters = {
    '1': [
      player('7', 'Karl', 'male', 1000),
      player('8', 'Tom', 'male', 1200),
      player('9', 'Lena', 'female', 900),
      player('10', 'Mia', 'unknown', 800),
    ],
    '2': [player('20', 'Gegner', 'male', 1000)],
  };
});

describe('BundesligaPlannerPage', () => {
  test('asks for a team first', () => {
    render(<BundesligaPlannerPage />);
    expect(screen.getByText(/Wähle deine Liga und dein Team/)).toBeInTheDocument();
    expect(screen.queryByText(/Mein Kader/)).not.toBeInTheDocument();
  });

  test('says why the league could not be loaded', () => {
    state.leagueFailed = true;
    render(<BundesligaPlannerPage />);
    expect(screen.getByText('Konnte Ligadaten nicht laden: kein Netz')).toBeInTheDocument();
  });

  test('picking my team fills in the opponents of the next match day and shows my squad, best first', async () => {
    render(<BundesligaPlannerPage />);
    await pickOwnTeam('KA-Boom');

    expect(screen.getByText('Gegner · Gruppe J · München · 2026-12-05')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Heidelberg entfernen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MRC I entfernen' })).toBeInTheDocument();
    expect(screen.getByText('Mein Kader (4/4 dabei)')).toBeInTheDocument();
    expect(screen.getAllByText(/^(Karl|Tom|Lena|Mia): 0$/).map((badge) => badge.textContent)).toEqual([
      'Tom: 0',
      'Karl: 0',
      'Lena: 0',
      'Mia: 0',
    ]);
  });

  test('my RG ID picks my team on its own', async () => {
    state.rgId = 'KAR7';
    render(<BundesligaPlannerPage />);
    expect(await screen.findByText('Mein Kader (4/4 dabei)')).toBeInTheDocument();
    expect(storedPlan()).toMatchObject({ ownTeamId: '1', matchDayId: 'g3', opponentIds: ['2', '3'] });
  });

  test('a team without a match day gets its opponents by hand, and nothing can be published', async () => {
    state.rosters['4'] = [player('40', 'Kim', 'male', 1000)];
    render(<BundesligaPlannerPage />);
    await pickOwnTeam('Köln');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Gegner · Manuell' }), 'heidel');
    await userEvent.click(screen.getByRole('button', { name: /Heidelberg/ }));

    expect(screen.getByRole('tab', { name: 'Heidelberg' })).toBeInTheDocument();
    expect(screen.getByText(/Die Gegner sind von Hand gewählt/)).toBeInTheDocument();
  });

  test('removing an opponent turns the match day into a manual one', async () => {
    render(<BundesligaPlannerPage />);
    await pickOwnTeam('KA-Boom');
    await userEvent.click(screen.getByRole('button', { name: 'Heidelberg entfernen' }));

    expect(screen.queryByRole('tab', { name: 'Heidelberg' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'MRC I' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Gegner · Manuell')).toBeInTheDocument();
  });

  test('an absent player leaves the lineup, and a corrected gender is kept', async () => {
    render(<BundesligaPlannerPage />);
    await pickOwnTeam('KA-Boom');
    await userEvent.click(screen.getByRole('switch', { name: /Tom/ }));

    expect(screen.getByText('Mein Kader (3/4 dabei)')).toBeInTheDocument();
    expect(screen.queryByText('Tom: 0')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: /Tom/ }));
    expect(screen.getByText('Tom: 0')).toBeInTheDocument();

    const womanButtons = screen.getAllByRole('button', { name: 'W' });
    await userEvent.click(womanButtons[womanButtons.length - 1]); // Mia is last in the squad
    expect(storedPlan().genderOverrides).toEqual({ '10': 'female' });
  });

  test('each opponent has its own lineup; reset clears only the shown one', async () => {
    localStorage.setItem(
      'bundesliga-planner-v1',
      JSON.stringify({
        ownTeamId: '1',
        matchDayId: 'g3',
        matchDayName: 'Gruppe J',
        opponentIds: ['2', '3'],
        lineups: {
          '2613:1:2': { ...emptyBoards(), open1: ['7', '8'] },
          '2613:1:3': { ...emptyBoards(), women: ['7', '9'] },
        },
      })
    );
    render(<BundesligaPlannerPage />);
    expect(screen.getByText('Karl: 2')).toBeInTheDocument();
    // Karl in the women's board against MRC I is an error on that opponent's lineup only.
    expect(screen.queryByText(/beide Spielerinnen müssen weiblich sein/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'MRC I' }));
    expect(screen.getByText(/beide Spielerinnen müssen weiblich sein/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Zurücksetzen' }));
    expect(screen.getByText('Karl: 1')).toBeInTheDocument();
    expect(storedPlan().lineups['2613:1:3']).toEqual(emptyBoards());
  });

  test('too many external players: big warning and a mark on the tab, but publishing stays possible', async () => {
    useSixPlayers();
    render(<BundesligaPlannerPage />);
    expect(screen.getAllByText('6 von 6 · 100 %')).toHaveLength(2); // club members and legionnaires

    await userEvent.click(screen.getByRole('button', { name: 'Extern: Karl' }));
    expect(screen.getByText('5 von 6 · 83 %')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Extern: Lena' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Nur 4 von 6 eingesetzten Spielern sind im Verein (67 %, nötig sind 70 %). Höchstens 1 Externer ist erlaubt.'
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Extern: Karl, Lena');
    expect(screen.getByRole('tab', { name: 'Heidelberg' }).querySelector('svg')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aufstellung veröffentlichen' })).toBeEnabled();
    expect(storedPlan().exceptionIds).toEqual({ external: ['7', '9'], legionnaire: [] });
  });

  test('the 2. Bundesliga only limits legionnaires, lower leagues nothing', () => {
    useSixPlayers();
    state.league = { ...league, leagueName: '2. Bundesliga' };
    const { unmount } = render(<BundesligaPlannerPage />);
    expect(screen.getByRole('button', { name: 'Legionär: Karl' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Extern: Karl' })).not.toBeInTheDocument();
    unmount();

    state.league = { ...league, leagueName: '3. Liga' };
    render(<BundesligaPlannerPage />);
    expect(screen.getByText('Mein Kader (6/6 dabei)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Legionär: Karl' })).not.toBeInTheDocument();
  });

  test('the captain publishes the lineups of all opponents', async () => {
    render(<BundesligaPlannerPage />);
    await pickOwnTeam('KA-Boom');
    expect(screen.getByText('Noch nicht veröffentlicht')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Aufstellung veröffentlichen' }));

    await waitFor(() => expect(state.publish).toHaveBeenCalled());
    expect(state.publish.mock.calls[0][0]).toEqual({
      leagueId: 5,
      groupId: 'g3',
      teamId: '1',
      lineups: { '2': emptyBoards(), '3': emptyBoards() },
    });
  });

  test('a published plan can be published again only after a change', async () => {
    state.published = { lineups: { '2': {}, '3': {} }, published_at: '2026-12-01T10:00:00Z' };
    render(<BundesligaPlannerPage />);
    await pickOwnTeam('KA-Boom');
    expect(screen.getByRole('button', { name: 'Änderungen veröffentlichen' })).toBeDisabled();

    const [, firstSeat] = screen.getAllByRole('combobox'); // the first one is the league
    await userEvent.click(firstSeat);
    await userEvent.click(await screen.findByRole('option', { name: /Karl/ }));
    expect(screen.getByText('Änderungen nicht veröffentlicht')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Änderungen veröffentlichen' })).toBeEnabled();
  });

  test('without the captain right publishing is explained, not offered', async () => {
    state.isCaptain = false;
    render(<BundesligaPlannerPage />);
    await pickOwnTeam('KA-Boom');
    expect(screen.getByText(/Nur Captains können die Aufstellung/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aufstellung veröffentlichen' })).not.toBeInTheDocument();
  });

  test('the team search lists at most eight hits and says how many more there are', async () => {
    state.league = { ...league, teams: Array.from({ length: 10 }, (_, i) => team(`t${i}`, `Team ${i}`)) };
    render(<BundesligaPlannerPage />);
    const search = screen.getByRole('searchbox', { name: 'Mein Team' });
    await userEvent.type(search, 'team');
    expect(screen.getAllByRole('button', { name: /Team \d/ })).toHaveLength(8);
    expect(screen.getByText(/2 weitere/)).toBeInTheDocument();
    await userEvent.type(search, 'x');
    expect(screen.queryByRole('button', { name: /Team \d/ })).not.toBeInTheDocument();
  });
});

/** Karl's example: six players fill all five boards against Heidelberg. */
function useSixPlayers() {
  state.rosters['1'] = [
    player('8', 'Tom', 'male', 1200),
    player('7', 'Karl', 'male', 1000),
    player('11', 'Ben', 'male', 950),
    player('12', 'Jan', 'male', 940),
    player('9', 'Lena', 'female', 900),
    player('10', 'Mia', 'female', 800),
  ];
  localStorage.setItem(
    'bundesliga-planner-v1',
    JSON.stringify({
      ownTeamId: '1',
      matchDayId: 'g3',
      opponentIds: ['2'],
      lineups: {
        '2613:1:2': {
          open1: ['8', '7'],
          open2: ['11', '12'],
          women: ['9', '10'],
          mixed1: ['8', '9'],
          mixed2: ['7', '10'],
        },
      },
    })
  );
}

function emptyBoards() {
  return {
    open1: [null, null],
    open2: [null, null],
    women: [null, null],
    mixed1: [null, null],
    mixed2: [null, null],
  };
}
