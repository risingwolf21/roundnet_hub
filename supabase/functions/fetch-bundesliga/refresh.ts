// Writes the bundesliga tables: the active season with its leagues, and what the playerzone says about
// them. `scrape.ts` fetches the rows, the database functions called here replace them in one step.
import { createClient } from 'supabase';
import { type EncounterRef, findLeagues, livePlayerzone, type Rosters, scrapeGames, scrapeLeague } from './scrape.ts';

// Service-role client: the only writer of the bundesliga schema's tables.
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
  db: { schema: 'bundesliga' },
});

// A pause after every request, so a league (about 40 pages) does not flood the playerzone.
const REQUEST_PAUSE_MS = 250;
const get = livePlayerzone(REQUEST_PAUSE_MS);
// The nightly run reloads a league when it was refreshed longer ago than this.
const NIGHTLY_MIN_AGE_MS = 6 * 60 * 60 * 1000;
// Edge functions are stopped after 150 s: games are fetched for at most this long per call.
const GAMES_BUDGET_MS = 100_000;

type Season = { id: number; tournament_slug: string; name: string | null };
type League = {
  id: number;
  name: string;
  teams_page_id: string;
  schedule_slug: string | null;
  refreshed_at: string | null;
  refresh_error: string | null;
};

/** Makes the tournament the active season and stores its leagues. */
export async function activateSeason(slug: string): Promise<{ season: Season; leagues: League[] }> {
  const { name, leagues } = await findLeagues(get, slug);
  const { data, error } = await admin.rpc('activate_season', {
    p_slug: slug,
    p_name: name,
    p_leagues: leagues.map((league, index) => ({
      name: league.name,
      sort: index + 1,
      teams_page_id: league.teamsPageId,
      schedule_slug: league.scheduleSlug,
    })),
  });
  if (error) throw error;
  const id = data as number;
  return { season: { id, tournament_slug: slug, name }, leagues: await leaguesOf(id) };
}

/** The active season and its leagues; the leagues are found from playerzone the first time. */
export async function activeLeagues(): Promise<{ season: Season; leagues: League[] } | null> {
  const { data: season, error } = await admin
    .from('seasons')
    .select('id, tournament_slug, name')
    .eq('active', true)
    .maybeSingle();
  if (error) throw error;
  if (!season) return null;
  const leagues = await leaguesOf(season.id);
  return leagues.length ? { season, leagues } : await activateSeason(season.tournament_slug);
}

async function leaguesOf(seasonId: number): Promise<League[]> {
  const { data, error } = await admin
    .from('leagues')
    .select('id, name, teams_page_id, schedule_slug, refreshed_at, refresh_error')
    .eq('season_id', seasonId)
    .order('sort');
  if (error) throw error;
  return (data ?? []) as League[];
}

/** Scrapes one league and replaces its rows; returns counts for the admin screen. */
export async function refreshLeague(season: Season, league: League, withRosters: boolean) {
  try {
    const rows = await scrapeLeague(get, season.tournament_slug, league, withRosters);
    const { error } = await admin.rpc('replace_league', { p_league_id: league.id, p_data: rows });
    if (error) throw error;
    return {
      league: { id: league.id, name: league.name },
      teams: rows.teams.length,
      players: rows.players?.length ?? null,
      matchdays: rows.matchdays.length,
      encounters: rows.encounters.length,
      played: rows.encounters.filter((encounter) => encounter.winner !== null).length,
    };
  } catch (error) {
    await admin
      .from('leagues')
      .update({ refresh_error: String(error).slice(0, 500) })
      .eq('id', league.id);
    throw error;
  }
}

/** Fetches the games of the league's played encounters that have none stored yet, for GAMES_BUDGET_MS. */
export async function refreshGames(league: League) {
  const deadline = Date.now() + GAMES_BUDGET_MS;
  const { encounters, rosters } = await encountersWithoutGames(league.id);
  const result = await scrapeGames(get, encounters, rosters, deadline);
  if (result.games.length) {
    const { error } = await admin.rpc('store_games', { p_league_id: league.id, p_games: result.games });
    if (error) throw error;
  }
  return { league: { id: league.id, name: league.name }, fetched: result.done, pending: result.pending };
}

/** Played encounters with no games stored yet, and the league's rosters (they name most pairs' players). */
async function encountersWithoutGames(leagueId: number) {
  const [played, stored, players] = await Promise.all([
    admin
      .from('encounters')
      .select('pz_game_id, team1_id, team2_id')
      .eq('league_id', leagueId)
      .not('boards1', 'is', null),
    admin.from('games').select('pz_encounter_id').eq('league_id', leagueId),
    admin.from('team_players').select('pz_team_id, pz_player_id, name').eq('league_id', leagueId),
  ]);
  const failed = played.error ?? stored.error ?? players.error;
  if (failed) throw failed;

  const storedIds = new Set((stored.data ?? []).map((game) => game.pz_encounter_id as string));
  const encounters: EncounterRef[] = (played.data ?? [])
    .filter((encounter) => !storedIds.has(encounter.pz_game_id))
    .map(({ pz_game_id, team1_id, team2_id }) => ({ game_id: pz_game_id, team1_id, team2_id }));

  const rosters: Rosters = new Map();
  for (const player of players.data ?? []) {
    const roster = rosters.get(player.pz_team_id) ?? [];
    rosters.set(player.pz_team_id, [...roster, { id: player.pz_player_id, name: player.name }]);
  }
  return { encounters, rosters };
}

/** One step of the nightly refresh: the next stale league (rosters stay), else new games. */
export async function nightly() {
  const active = await activeLeagues();
  if (!active) return;
  // A league whose last refresh failed comes last, so it can't hold up the others.
  const [stale] = active.leagues.filter(isStale).sort((a, b) => Number(!!a.refresh_error) - Number(!!b.refresh_error));
  if (stale) {
    await refreshLeague(active.season, stale, false);
    return;
  }
  // The new games of the match days just played; what doesn't fit follows on the next call.
  for (const league of active.leagues) {
    const result = await refreshGames(league);
    if (result.fetched || result.pending) return;
  }
}

const isStale = (league: League) =>
  !league.refreshed_at || Date.now() - new Date(league.refreshed_at).getTime() > NIGHTLY_MIN_AGE_MS;
