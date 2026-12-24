import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { LeagueView } from '@/features/bundesliga/repository';

const { state } = vi.hoisted(() => ({
  state: {
    rgId: 'KAR7' as string | null,
    teamsOfPlayer: [] as { league_id: number; pz_team_id: string }[],
    leagues: [] as unknown[],
    published: null as unknown,
    lineupQueries: [] as unknown[][],
  },
}));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key),
    i18n: { resolvedLanguage: 'de' },
  }),
}));
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: ({ title }: { title?: string }) => <header>{title}</header> }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/tanstack/user', () => ({ useProfile: () => ({ data: { player: { rg_id: state.rgId } } }) }));

const team = (id: string, name: string) => ({
  pz_team_id: id,
  pz_team_version_id: `v${id}`,
  name,
  logo_url: null,
  rgx_total: 11640,
});
const view: LeagueView = {
  teams: [team('1', 'KA-Boom'), team('2', 'Heidelberg'), team('3', 'MRC I')],
  standings: [
    {
      pz_team_id: '1',
      position: 1,
      wins: 6,
      draws: 0,
      losses: 0,
      sets_for: 47,
      sets_against: 23,
      points_for: 1056,
      points_against: 876,
    },
    {
      pz_team_id: '2',
      position: 2,
      wins: 3,
      draws: 0,
      losses: 3,
      sets_for: 30,
      sets_against: 30,
      points_for: 0,
      points_against: 0,
    },
  ],
  matchdays: [
    { pz_matchday_id: '110', number: 1 },
    { pz_matchday_id: '112', number: 3 },
  ],
  groups: [
    { pz_group_id: 'g1', pz_matchday_id: '110', name: 'Gruppe B', play_date: '2026-10-18', city: 'Karlsruhe' },
    { pz_group_id: 'g3', pz_matchday_id: '112', name: 'Gruppe J', play_date: '2026-12-05', city: 'München' },
  ],
  encounters: [
    {
      pz_game_id: 'e1',
      pz_group_id: 'g1',
      team1_id: '2',
      team2_id: '1',
      boards1: 0,
      boards2: 5,
      sets1: 0,
      sets2: 10,
      winner: 2,
    },
    {
      pz_game_id: 'e3',
      pz_group_id: 'g3',
      team1_id: '3',
      team2_id: '1',
      boards1: null,
      boards2: null,
      sets1: null,
      sets2: null,
      winner: null,
    },
  ],
  games: [
    {
      pz_game_id: 'x1',
      pz_encounter_id: 'e1',
      sort: 1,
      discipline: 'Mixed 1',
      pair1_name: 'Huber/Graf',
      pair2_name: 'Senger/Wolf',
      pair1_players: ['5', '6'],
      pair2_players: ['7', '8'],
      sets: [
        [13, 17],
        [15, 17],
      ],
      winner: 2,
    },
  ],
};

vi.mock('@/features/bundesliga/useBundesliga', () => ({
  useBundesligaSeason: () => ({
    data: { id: 1, tournament_slug: 's', name: 'DRL', leagues: state.leagues },
    isLoading: false,
    isError: false,
  }),
  useTeamsOfPlayer: () => ({ data: state.teamsOfPlayer, isLoading: false, isError: false }),
  useLeagueView: (id: number | null) => ({ data: id ? view : undefined, isLoading: false, isError: false }),
  usePublishedLineup: (...args: unknown[]) => {
    state.lineupQueries.push(args);
    return { data: args[0] ? state.published : undefined };
  },
  useRosters: () => ({
    data: {
      '1': [
        { id: '7', name: 'Karl' },
        { id: '8', name: 'Tom' },
        { id: '9', name: 'Lena' },
        { id: '10', name: 'Mia' },
      ],
    },
  }),
}));

import { BundesligaHomeRow } from '@/features/bundesliga/BundesligaHomeRow';
import BundesligaTeamPage from '@/features/bundesliga/BundesligaTeamPage';

const league = {
  id: 1,
  name: '1. Bundesliga',
  sort: 1,
  teams_page_id: '2613',
  refreshed_at: '2026-11-22T02:00:00Z',
  refresh_error: null,
};

beforeEach(() => {
  localStorage.clear();
  state.rgId = 'KAR7';
  state.teamsOfPlayer = [{ league_id: 1, pz_team_id: '1' }];
  state.leagues = [league];
  state.published = null;
  state.lineupQueries = [];
});

describe('BundesligaTeamPage', () => {
  test('shows my team with its rank, results, the next match day and the table', () => {
    render(<BundesligaTeamPage />);

    expect(screen.getByRole('heading', { name: 'KA-Boom' })).toBeInTheDocument();
    expect(screen.getByText('bundesliga.team.myTeam')).toBeInTheDocument();
    expect(screen.getByText(/bundesliga\.team\.rank .*"position":1,"count":2/)).toBeInTheDocument();
    // Match day 1, away at Heidelberg: shown from our side as a 5:0 win.
    expect(screen.getByText('5:0')).toBeInTheDocument();
    expect(screen.getByText('bundesliga.team.result.win')).toBeInTheDocument();
    // Match day 3 is open and is the next one.
    expect(screen.getByText(/bundesliga\.team\.next .*"number":3/)).toBeInTheDocument();
    expect(screen.getByText('bundesliga.team.result.open')).toBeInTheDocument();
    // Table with our row and its set difference.
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('+24')).toBeInTheDocument();
  });

  test('an encounter opens to its games, with the player’s own game marked', async () => {
    render(<BundesligaTeamPage />);
    expect(screen.getByText(/bundesliga\.team\.myGames/)).toBeInTheDocument();
    expect(screen.queryByText('Senger/Wolf')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /bundesliga\.team\.showGames/ }));
    expect(screen.getByText('Senger/Wolf')).toBeInTheDocument();
    expect(screen.getByText('Huber/Graf')).toBeInTheDocument();
    // Our points per set first (we are side 2 of e1), theirs below.
    expect(screen.getAllByText('17')).toHaveLength(2);
    expect(screen.getByText('13')).toBeInTheDocument();
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText('bundesliga.team.myGame')).toBeInTheDocument();
  });

  test('the published lineup of the next match day shows my games, and the whole lineup on demand', async () => {
    state.published = {
      published_at: '2026-11-28T17:04:00Z',
      lineups: {
        '3': { open1: ['7', '8'], open2: [null, null], women: ['9', '10'], mixed1: ['8', '10'], mixed2: ['9', '7'] },
      },
    };
    render(<BundesligaTeamPage />);

    // Asked for the next match day's group (g3) of my team.
    expect(state.lineupQueries).toContainEqual([1, 'g3', '1']);
    expect(screen.getByText(/bundesliga\.lineup\.myGames .*"count":2/)).toBeInTheDocument();
    expect(screen.getByText(/bundesliga\.lineup\.versus .*MRC I/)).toBeInTheDocument();
    expect(screen.getByText(/bundesliga\.lineup\.with .*Tom/)).toBeInTheDocument();
    expect(screen.getByText(/bundesliga\.lineup\.with .*Lena/)).toBeInTheDocument();
    expect(screen.queryByText('Mia · Lena')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'bundesliga.lineup.showAll' }));
    expect(screen.getByText('Tom · Mia')).toBeInTheDocument();
    expect(screen.getByText('bundesliga.lineup.free · bundesliga.lineup.free')).toBeInTheDocument();
  });

  test('without a published lineup the next match day stays as it was', () => {
    render(<BundesligaTeamPage />);
    expect(screen.queryByText(/bundesliga\.lineup\./)).not.toBeInTheDocument();
  });

  test('another team’s lineup is not asked for', async () => {
    localStorage.setItem('bundesliga-team-v1', JSON.stringify({ leagueId: 1, teamId: '3' }));
    render(<BundesligaTeamPage />);
    expect(state.lineupQueries.every(([leagueId]) => !leagueId)).toBe(true);
  });

  test('a player in no roster gets an explanation, the team picker and the planner', () => {
    state.teamsOfPlayer = [];
    render(<BundesligaTeamPage />);

    expect(screen.getByText('bundesliga.team.notFoundTitle')).toBeInTheDocument();
    expect(screen.getByText(/bundesliga\.team\.notFoundWithId .*KAR7/)).toBeInTheDocument();
    expect(screen.getByText('bundesliga.team.pickTitle')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bundesliga.team.planLineup' })).toBeInTheDocument();
  });

  test('before any league is loaded it says so', () => {
    state.leagues = [];
    render(<BundesligaTeamPage />);
    expect(screen.getByText('bundesliga.team.noDataTitle')).toBeInTheDocument();
  });

  test('another team can be picked, is remembered, and leads back to mine', async () => {
    render(<BundesligaTeamPage />);
    await userEvent.click(screen.getByRole('button', { name: 'bundesliga.team.otherTeam' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'bundesliga.team.team' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Heidelberg' }));

    expect(screen.getByRole('heading', { name: 'Heidelberg' })).toBeInTheDocument();
    expect(screen.queryByText('bundesliga.team.myTeam')).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('bundesliga-team-v1')!)).toEqual({ leagueId: 1, teamId: '2' });

    await userEvent.click(screen.getByRole('button', { name: 'bundesliga.team.otherTeam' }));
    await userEvent.click(screen.getByRole('button', { name: 'bundesliga.team.backToMine' }));
    expect(screen.getByRole('heading', { name: 'KA-Boom' })).toBeInTheDocument();
    expect(localStorage.getItem('bundesliga-team-v1')).toBeNull();
  });
});

describe('BundesligaHomeRow', () => {
  const published = (seats: (string | null)[]) => ({
    published_at: '2026-11-28T17:04:00Z',
    lineups: { '3': { open1: seats, mixed2: seats } },
  });

  test('lists my boards of the next match day', () => {
    state.published = published(['7', null]);
    render(<BundesligaHomeRow />);
    expect(screen.getByText(/bundesliga\.home\.title .*"number":3/)).toBeInTheDocument();
    expect(screen.getByText(/München · bundesliga\.home\.games .*"count":2/)).toBeInTheDocument();
    expect(screen.getByText('Open 1, Mixed 2')).toBeInTheDocument();
  });

  test('shows nothing without a published lineup or when I am not in it', () => {
    const { container, rerender } = render(<BundesligaHomeRow />);
    expect(container).toBeEmptyDOMElement();
    state.published = published(['8', '9']);
    rerender(<BundesligaHomeRow />);
    expect(container).toBeEmptyDOMElement();
  });
});
