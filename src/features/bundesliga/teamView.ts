// Pure helpers that turn a league's rows into what the Bundesliga screens show.
import type {
  BundesligaEncounter,
  BundesligaGame,
  BundesligaGroup,
  BundesligaStanding,
  BundesligaTeam,
  LeagueView,
} from './repository';

export type EncounterResult = 'win' | 'loss' | 'draw' | 'open';

/** One game of an encounter from the team's side. */
export interface TeamGame {
  id: string;
  discipline: string | null;
  /** "Wimmer/Wolf" */
  ours: string | null;
  theirs: string | null;
  /** Points per set, ours first. */
  sets: [number, number][];
  result: 'win' | 'loss' | 'open';
  /** The player we show the page for played it. */
  mine: boolean;
}

export interface TeamEncounter {
  gameId: string;
  opponent: BundesligaTeam;
  /** Boards and sets from our side; null while not played. */
  boards: [number, number] | null;
  sets: [number, number] | null;
  result: EncounterResult;
  /** Its single games; empty until they are loaded (or while not played). */
  games: TeamGame[];
}

export interface TeamMatchday {
  id: string;
  number: number;
  group: BundesligaGroup;
  encounters: TeamEncounter[];
  /** Every encounter of this match day has a result. */
  played: boolean;
}

export interface TeamOverview {
  team: BundesligaTeam;
  standing: BundesligaStanding | null;
  /** Number of teams in the table. */
  tableSize: number;
  matchdays: TeamMatchday[];
  /** The first match day not fully played yet. */
  next: TeamMatchday | null;
}

const unknownTeam = (id: string): BundesligaTeam => ({
  pz_team_id: id,
  pz_team_version_id: '',
  name: id,
  logo_url: null,
  rgx_total: null,
});

/**
 * One team's season: its encounters per match day (from its side) with their games, its table row and
 * the next match day. `playerId` (a playerzone player id) marks that player's games.
 */
export function teamOverview(view: LeagueView, teamId: string, playerId: string | null = null): TeamOverview | null {
  const team = view.teams.find((candidate) => candidate.pz_team_id === teamId);
  if (!team) return null;
  const matchdays = view.groups
    .map((group) => teamMatchday(view, group, teamId, playerId))
    .filter((matchday) => matchday.encounters.length > 0)
    .sort(byNumberThenDate);
  return {
    team,
    standing: view.standings.find((standing) => standing.pz_team_id === teamId) ?? null,
    tableSize: view.standings.length,
    matchdays,
    next: matchdays.find((matchday) => !matchday.played) ?? null,
  };
}

const byNumberThenDate = (a: TeamMatchday, b: TeamMatchday) =>
  a.number - b.number || (a.group.play_date ?? '').localeCompare(b.group.play_date ?? '');

/** The team's encounters in one match-day group; none when the team is not in the group. */
function teamMatchday(view: LeagueView, group: BundesligaGroup, teamId: string, playerId: string | null): TeamMatchday {
  const encounters = view.encounters
    .filter((row) => row.pz_group_id === group.pz_group_id && (row.team1_id === teamId || row.team2_id === teamId))
    .map((row) => teamEncounter(view, row, teamId, playerId));
  return {
    id: group.pz_matchday_id,
    number: view.matchdays.find((matchday) => matchday.pz_matchday_id === group.pz_matchday_id)?.number ?? 0,
    group,
    encounters,
    played: encounters.every((encounter) => encounter.result !== 'open'),
  };
}

function teamEncounter(
  view: LeagueView,
  row: BundesligaEncounter,
  teamId: string,
  playerId: string | null
): TeamEncounter {
  const weAreSide1 = row.team1_id === teamId;
  const opponentId = weAreSide1 ? row.team2_id : row.team1_id;
  const boards = scoreFromOurSide(row.boards1, row.boards2, weAreSide1);
  return {
    gameId: row.pz_game_id,
    opponent: view.teams.find((team) => team.pz_team_id === opponentId) ?? unknownTeam(opponentId),
    boards,
    sets: scoreFromOurSide(row.sets1, row.sets2, weAreSide1),
    result: row.winner === null ? resultWithoutWinner(boards) : winOrLoss(row.winner, weAreSide1),
    games: view.games
      .filter((game) => game.pz_encounter_id === row.pz_game_id)
      .sort((a, b) => a.sort - b.sort)
      .map((game) => teamGame(game, weAreSide1, playerId)),
  };
}

function teamGame(game: BundesligaGame, weAreSide1: boolean, playerId: string | null): TeamGame {
  const ourPlayers = weAreSide1 ? game.pair1_players : game.pair2_players;
  return {
    id: game.pz_game_id,
    discipline: game.discipline,
    ours: weAreSide1 ? game.pair1_name : game.pair2_name,
    theirs: weAreSide1 ? game.pair2_name : game.pair1_name,
    sets: game.sets.map(([points1, points2]) => (weAreSide1 ? [points1, points2] : [points2, points1])),
    result: game.winner === null ? 'open' : winOrLoss(game.winner, weAreSide1),
    mine: !!playerId && ourPlayers.includes(playerId),
  };
}

/** The score with our number first, or null while not played. */
function scoreFromOurSide(side1: number | null, side2: number | null, weAreSide1: boolean): [number, number] | null {
  if (side1 === null || side2 === null) return null;
  return weAreSide1 ? [side1, side2] : [side2, side1];
}

const winOrLoss = (winner: 1 | 2, weAreSide1: boolean) => ((winner === 1) === weAreSide1 ? 'win' : 'loss');

/** Without a winner, equal boards are a draw, unless it is 0:0 (then it was not played yet). */
const resultWithoutWinner = (boards: [number, number] | null): EncounterResult => {
  const isDraw = boards !== null && boards[0] === boards[1] && boards[0] > 0;
  return isDraw ? 'draw' : 'open';
};

/** A match-day group as the planner uses it: who plays whom on that day. */
export interface PlannerMatchDay {
  id: string;
  md: string | null;
  name: string;
  date: string | null;
  city: string | null;
  teams: { teamId: string; teamVersionId: string; name: string }[];
}

/** The groups of the next match day not fully played yet (else the last one), for the planner. */
export function plannerMatchDays(view: LeagueView): PlannerMatchDay[] {
  const groupsOf = (matchdayId: string) => view.groups.filter((group) => group.pz_matchday_id === matchdayId);
  const encountersOf = (groupId: string) => view.encounters.filter((row) => row.pz_group_id === groupId);
  const isOpen = (group: BundesligaGroup) => encountersOf(group.pz_group_id).some((row) => row.winner === null);

  const matchdays = [...view.matchdays].sort((a, b) => a.number - b.number);
  const next =
    matchdays.find((matchday) => groupsOf(matchday.pz_matchday_id).some(isOpen)) ?? matchdays[matchdays.length - 1];
  if (!next) return [];

  return groupsOf(next.pz_matchday_id).map((group) => {
    const teamIds = new Set(encountersOf(group.pz_group_id).flatMap((row) => [row.team1_id, row.team2_id]));
    return {
      id: group.pz_group_id,
      md: String(next.number),
      name: group.name ?? '',
      date: group.play_date,
      city: group.city,
      teams: [...teamIds].map((teamId) => {
        const team = view.teams.find((candidate) => candidate.pz_team_id === teamId);
        return { teamId, teamVersionId: team?.pz_team_version_id ?? '', name: team?.name ?? teamId };
      }),
    };
  });
}
