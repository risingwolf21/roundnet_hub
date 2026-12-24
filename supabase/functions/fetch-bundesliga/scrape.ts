// Walks the playerzone pages of one tournament and turns them into the rows the
// bundesliga_* tables hold. Page fetching is passed in, so this runs without a database.
import {
  type EncounterTeam,
  type LeagueNav,
  parseLeagueNav,
  parseGames,
  parseMdGroup,
  parseMdGroupIds,
  parseRoster,
  parseScheduleNav,
  parseStandings,
  parseTeams,
  rosterHtmlFromResponse,
  type ScrapedGame,
} from './parse.ts';

export const PZ = 'https://playerzone.roundnetgermany.de';

/** Loads one playerzone path ("/tournaments/…") and returns its body; throws on HTTP errors. */
export type GetPage = (path: string) => Promise<string>;

/** A GetPage on the live playerzone that pauses after every request (a league is ~40 requests). */
export const livePlayerzone =
  (pauseMs: number): GetPage =>
  async (path) => {
    const res = await fetch(`${PZ}${path}`, { headers: { Accept: 'text/html,application/json' } });
    const body = await res.text();
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    if (!res.ok) throw new Error(`Playerzone ${path}: ${res.status} ${res.statusText}`);
    return body;
  };

export interface LeagueRef {
  teams_page_id: string;
  schedule_slug: string | null;
}

/** The p_data of bundesliga.replace_league. */
export interface LeagueRows {
  teams: {
    team_id: string;
    team_version_id: string;
    name: string;
    logo_url: string | null;
    rgx_total: number | null;
  }[];
  players?: {
    team_id: string;
    player_id: string;
    name: string;
    gender: string;
    rg_index: number | null;
    avatar_url: string | null;
    pro: boolean;
  }[];
  matchdays: { matchday_id: string; number: number }[];
  groups: {
    group_id: string;
    matchday_id: string;
    name: string | null;
    play_date: string | null;
    city: string | null;
  }[];
  encounters: {
    game_id: string;
    group_id: string;
    team1_id: string;
    team2_id: string;
    boards1: number | null;
    boards2: number | null;
    sets1: number | null;
    sets2: number | null;
    winner: 1 | 2 | null;
  }[];
  standings: {
    team_id: string;
    position: number;
    wins: number;
    draws: number;
    losses: number;
    sets_for: number;
    sets_against: number;
    points_for: number;
    points_against: number;
  }[];
}

/** The tournament's name and leagues, from its teams and schedule dropdowns. */
export async function findLeagues(get: GetPage, slug: string): Promise<{ name: string | null; leagues: LeagueNav[] }> {
  const overview = await get(`/tournaments/${slug}`);
  const teamsPageId = overview.match(new RegExp(`/tournaments/${slug}/teams/(\\d+)`))?.[1];
  if (!teamsPageId) throw new Error('Auf der Turnierseite ist keine Teams-Seite verlinkt.');
  const scheduleSlug = overview.match(new RegExp(`/tournaments/${slug}/schedule/([a-z0-9-]+)`))?.[1] ?? null;

  const teamsHtml = await get(`/tournaments/${slug}/teams/${teamsPageId}`);
  const scheduleHtml = scheduleSlug ? await get(`/tournaments/${slug}/schedule/${scheduleSlug}`) : '';
  const found = parseLeagueNav(overview + teamsHtml + scheduleHtml, slug);
  const name = overview.match(/<meta property="og:title"\s+content="\s*([^"]+?)\s*"/)?.[1]?.split(' | ')[0] ?? null;
  // A tournament with one league has no dropdown: use the pages linked from the overview.
  return { name, leagues: found.length ? found : [{ name: 'Liga', teamsPageId, scheduleSlug }] };
}

/** Everything of one league: teams, (rosters,) all match days with every group, and the table. */
export async function scrapeLeague(
  get: GetPage,
  slug: string,
  league: LeagueRef,
  withRosters: boolean
): Promise<LeagueRows> {
  const base = `/tournaments/${slug}`;
  const teams = teamCollector();
  for (const team of parseTeams(await get(`${base}/teams/${league.teams_page_id}`))) teams.add(team, team.rgxTotal);

  const rows: LeagueRows = { teams: [], matchdays: [], groups: [], encounters: [], standings: [] };
  if (league.schedule_slug) {
    const schedule = `${base}/schedule/${league.schedule_slug}`;
    await scrapeMatchdays(get, schedule, rows, teams);
    await scrapeStandings(get, schedule, rows, teams);
  }
  rows.teams = teams.rows();
  if (withRosters) rows.players = await scrapeRosters(get, rows.teams);
  return rows;
}

/**
 * Collects one row per team. The teams page comes first and knows the RGX total; teams that only appear
 * in the schedule or the table (e.g. withdrawn) still need a row.
 */
function teamCollector() {
  const teams = new Map<string, LeagueRows['teams'][number]>();
  return {
    add: (team: EncounterTeam, rgxTotal: number | null = null) => {
      if (teams.has(team.teamId)) return;
      teams.set(team.teamId, {
        team_id: team.teamId,
        team_version_id: team.teamVersionId,
        name: team.name,
        logo_url: team.logoUrl,
        rgx_total: rgxTotal,
      });
    },
    rows: () => [...teams.values()],
  };
}
type TeamCollector = ReturnType<typeof teamCollector>;

/** Adds every match day with its groups and encounters to the rows. */
async function scrapeMatchdays(get: GetPage, schedule: string, rows: LeagueRows, teams: TeamCollector) {
  const { groupId: scheduleGroupId, matchDays } = parseScheduleNav(await get(schedule));
  const groupParam = scheduleGroupId ? `&group_id=${scheduleGroupId}` : '';
  for (const matchDay of matchDays) {
    rows.matchdays.push({ matchday_id: matchDay.id, number: matchDay.number });
    const path = `${schedule}?type=games${groupParam}&md=${matchDay.id}`;
    const page = await get(path);
    for (const groupId of parseMdGroupIds(page)) {
      // Each page renders one group; the others need their own request.
      const group = parseMdGroup(page, groupId) ?? parseMdGroup(await get(`${path}&md_group=${groupId}`), groupId);
      if (!group) continue;
      rows.groups.push({
        group_id: group.id,
        matchday_id: matchDay.id,
        name: group.name,
        play_date: group.date,
        city: group.city,
      });
      for (const encounter of group.encounters) {
        teams.add(encounter.team1);
        teams.add(encounter.team2);
        rows.encounters.push({
          game_id: encounter.gameId,
          group_id: group.id,
          team1_id: encounter.team1.teamId,
          team2_id: encounter.team2.teamId,
          boards1: encounter.boards?.[0] ?? null,
          boards2: encounter.boards?.[1] ?? null,
          sets1: encounter.sets?.[0] ?? null,
          sets2: encounter.sets?.[1] ?? null,
          winner: encounter.winner,
        });
      }
    }
  }
}

/** Adds the league table to the rows. */
async function scrapeStandings(get: GetPage, schedule: string, rows: LeagueRows, teams: TeamCollector) {
  for (const standing of parseStandings(await get(`${schedule}?type=ranking`))) {
    teams.add(standing.team);
    rows.standings.push({
      team_id: standing.team.teamId,
      position: standing.position,
      wins: standing.wins,
      draws: standing.draws,
      losses: standing.losses,
      sets_for: standing.setsFor,
      sets_against: standing.setsAgainst,
      points_for: standing.pointsFor,
      points_against: standing.pointsAgainst,
    });
  }
}

/** The players of every team, one request per team. */
async function scrapeRosters(get: GetPage, teams: LeagueRows['teams']) {
  const players: NonNullable<LeagueRows['players']> = [];
  for (const team of teams) {
    for (const player of await fetchRoster(get, team.team_version_id)) {
      players.push({
        team_id: team.team_id,
        player_id: player.id,
        name: player.name,
        gender: player.gender,
        rg_index: player.rgIndex,
        avatar_url: player.avatarUrl,
        pro: player.pro,
      });
    }
  }
  return players;
}

/** The players of a team version; a game's pair is one too, with two players. */
const fetchRoster = async (get: GetPage, teamVersionId: string) =>
  parseRoster(rosterHtmlFromResponse(await get(`/tournament/get-team-info?id=${encodeURIComponent(teamVersionId)}`)));

/** A played encounter whose games are not stored yet. */
export interface EncounterRef {
  game_id: string;
  team1_id: string;
  team2_id: string;
}

/** The rows of bundesliga.store_games. */
export interface GameRow {
  game_id: string;
  encounter_id: string;
  sort: number;
  discipline: string | null;
  pair1_name: string | null;
  pair2_name: string | null;
  /** Playerzone player ids of each side's pair. */
  pair1_players: string[];
  pair2_players: string[];
  sets: [number, number][];
  winner: 1 | 2 | null;
}

type RosterPlayer = { id: string; name: string };

/** Playerzone team id → its players. */
export type Rosters = Map<string, RosterPlayer[]>;

/**
 * The players of a pair named "Wimmer/Wolf": each surname that fits exactly one player of the team's
 * roster ("Karl Wolf"), else null (then the pair's own roster on playerzone decides).
 */
export function pairFromRoster(pairName: string, roster: RosterPlayer[]): string[] | null {
  const ids: string[] = [];
  for (const surname of pairName.split('/').map((part) => part.trim().toLowerCase())) {
    const hits = roster.filter(({ name }) => ` ${name.toLowerCase()}`.endsWith(` ${surname}`));
    if (!surname || hits.length !== 1 || ids.includes(hits[0].id)) return null;
    ids.push(hits[0].id);
  }
  return ids.length ? ids : null;
}

/**
 * The games of the given encounters, one request each (plus one per pair the rosters can't tell),
 * until `deadline` (ms since epoch): an encounter is only returned complete, the rest stay pending.
 */
export async function scrapeGames(
  get: GetPage,
  encounters: EncounterRef[],
  rosters: Rosters,
  deadline: number
): Promise<{ games: GameRow[]; done: number; pending: number }> {
  const games: GameRow[] = [];
  let done = 0;
  for (const encounter of encounters) {
    if (Date.now() >= deadline) break;
    games.push(...(await scrapeEncounterGames(get, encounter, rosters)));
    done++;
  }
  return { games, done, pending: encounters.length - done };
}

async function scrapeEncounterGames(get: GetPage, encounter: EncounterRef, rosters: Rosters): Promise<GameRow[]> {
  const page = rosterHtmlFromResponse(await get(`/ajax/get-subgames/${encounter.game_id}`));
  const rows: GameRow[] = [];
  for (const [index, game] of parseGames(page).entries()) {
    rows.push({
      game_id: game.gameId,
      encounter_id: encounter.game_id,
      sort: index + 1,
      discipline: game.discipline,
      pair1_name: game.pair1?.name ?? null,
      pair2_name: game.pair2?.name ?? null,
      pair1_players: await playersOfPair(get, game.pair1, rosters.get(encounter.team1_id)),
      pair2_players: await playersOfPair(get, game.pair2, rosters.get(encounter.team2_id)),
      sets: game.sets,
      winner: game.winner,
    });
  }
  return rows;
}

/** The ids of a pair's players: from the team's roster when its names are clear, else from playerzone. */
async function playersOfPair(get: GetPage, pair: ScrapedGame['pair1'], roster: RosterPlayer[] = []): Promise<string[]> {
  if (!pair) return [];
  return pairFromRoster(pair.name, roster) ?? (await fetchRoster(get, pair.id)).map((player) => player.id);
}
