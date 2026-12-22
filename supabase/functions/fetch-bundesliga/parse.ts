// Pure parsers for the playerzone HTML — no IO, no Deno globals, so they can be unit-tested.
import { load } from 'cheerio';

export interface ScrapedTeam {
  teamId: string;
  teamVersionId: string;
  name: string;
  logoUrl: string | null;
  rgxTotal: number | null;
  firstNames: string[];
}

/** A league as the tournament's dropdowns list it: its teams page id and its schedule slug. */
export interface LeagueNav {
  name: string; // e.g. "1. Bundesliga"
  teamsPageId: string; // /tournaments/<slug>/teams/<id>
  scheduleSlug: string | null; // /tournaments/<slug>/schedule/<scheduleSlug>
}

export interface ScheduleNav {
  groupId: string | null; // the schedule's `group_id` query parameter
  matchDays: { id: string; number: number }[];
}

export interface EncounterTeam {
  teamId: string;
  teamVersionId: string;
  name: string;
  logoUrl: string | null;
}

export interface ScrapedEncounter {
  gameId: string;
  team1: EncounterTeam;
  team2: EncounterTeam;
  /** Boards won (the "summary" score, e.g. 4:1); null while not played. */
  boards: [number, number] | null;
  /** Sets won over all boards (e.g. 8:3); null while not played. */
  sets: [number, number] | null;
  winner: 1 | 2 | null;
}

export interface ScrapedMdGroup {
  id: string; // md_group id
  name: string | null; // e.g. "Gruppe A"
  date: string | null; // ISO yyyy-mm-dd
  city: string | null;
  encounters: ScrapedEncounter[];
}

export interface ScrapedStanding {
  position: number;
  team: EncounterTeam;
  wins: number;
  draws: number;
  losses: number;
  setsFor: number;
  setsAgainst: number;
  pointsFor: number;
  pointsAgainst: number;
}

export type Gender = 'male' | 'female' | 'unknown';

export interface ScrapedPlayer {
  id: string; // numeric playerzone player id
  slug: string;
  name: string;
  gender: Gender;
  rgIndex: number | null;
  avatarUrl: string | null;
  pro: boolean;
}

export const num = (s: string | undefined | null): number | null => {
  if (!s) return null;
  const cleaned = String(s).replace(/[^0-9.]/g, '');
  // No digits at all (e.g. a "Pro" badge, "-", "N/A") → unknown, not 0.
  // (Number('') is 0, which would otherwise masquerade as a real score.)
  if (cleaned === '') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
};

type Html = ReturnType<ReturnType<typeof load>>;

/** The ids in an element's `load_team_info(<team id>, <team version id>)` click handler. */
const teamInfo = (element: Html): { teamId: string; teamVersionId: string } | null => {
  const found = (element.attr('onclick') ?? '').match(/load_team_info\(\s*(\d+)\s*,\s*(\d+)/);
  return found ? { teamId: found[1], teamVersionId: found[2] } : null;
};

/** The two sides of a game card (an encounter or a single game). */
const sidesOf = (card: Html) => card.children('.teams').children('.team');

const winnerOf = (sides: Html): 1 | 2 | null => {
  if (sides.eq(0).hasClass('winner')) return 1;
  if (sides.eq(1).hasClass('winner')) return 2;
  return null;
};

/** The two scores in an element, side 1 first; null while there are none. */
const scorePair = (element: Html): [number, number] | null => {
  const scores = element.find('.score');
  if (scores.length !== 2) return null;
  const score1 = num(scores.eq(0).text());
  const score2 = num(scores.eq(1).text());
  return score1 === null || score2 === null ? null : [score1, score2];
};

/** Teams of one league from the teams page. */
export function parseTeams(html: string): ScrapedTeam[] {
  const $ = load(html);
  const teams: ScrapedTeam[] = [];
  $('.tournament-team-card').each((_index, element) => {
    const card = $(element);
    const ids = teamInfo(card);
    if (!ids) return;
    const firstNames = card
      .find('.team-card-players span')
      .toArray()
      .map((span) => $(span).text().trim())
      .filter(Boolean);
    teams.push({
      ...ids,
      name: card.find('.team-card-name').first().text().trim(),
      logoUrl: card.find('.team-card-logos.logos-club img').first().attr('src') ?? null,
      rgxTotal: num(card.attr('data-rgx')),
      firstNames,
    });
  });
  return teams;
}

export const genderFrom = (historyArg: string | undefined, avatar: string | null): Gender => {
  if (historyArg === '1') return 'male';
  if (historyArg === '2') return 'female';
  if (avatar?.includes('profile_m')) return 'male';
  if (avatar?.includes('profile_f')) return 'female';
  return 'unknown';
};

/** Roster from the get-team-info AJAX response's HTML fragment. */
export function parseRoster(rosterHtml: string): ScrapedPlayer[] {
  const $ = load(rosterHtml);
  const players: ScrapedPlayer[] = [];
  $('.player-team-card').each((_index, element) => {
    const card = $(element);
    const profileLink = card.find('a[href^="/players/"]').first().attr('href') ?? '';
    const [, id, slug] = profileLink.match(/\/players\/(\d+)-([^/?"]*)/) ?? [];
    if (!id) return;
    const avatarUrl = card.find('.player-img img').first().attr('src') ?? null;
    const badge = card.find('rg-score-badge').first();
    const historyArg = (card.html() ?? '').match(/show_history\(\s*\d+\s*,\s*(\d+)\s*\)/)?.[1];
    players.push({
      id,
      slug,
      name: card.find('.rg-team-popup--name, .player-name').first().text().trim() || slug.replace(/-/g, ' '),
      gender: genderFrom(historyArg, avatarUrl),
      rgIndex: num(badge.attr('score')),
      avatarUrl,
      pro: badge.attr('pro') !== undefined,
    });
  });
  return players;
}

/** Extracts the HTML fragment out of the get-team-info response (JSON {html} or raw HTML). */
export function rosterHtmlFromResponse(body: string): string {
  try {
    const parsed = JSON.parse(body);
    if (parsed && typeof parsed.html === 'string') return parsed.html;
  } catch {
    // already HTML
  }
  return body;
}

/** "https://playerzone…/tournaments/793-…-2026-2027/overview" (or the bare slug) → "793-…-2026-2027". */
export const tournamentSlug = (link: string): string | null =>
  link
    .trim()
    .match(/(?:^|\/tournaments\/)(\d+-[a-z0-9-]+?)(?:\/|$|\?|#)/i)?.[1]
    ?.toLowerCase() ?? null;

/** "17.10.2026" → "2026-10-17"; anything else → null. */
export const isoDate = (s: string | null | undefined): string | null => {
  const [, day, month, year] = (s ?? '').trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/) ?? [];
  return day ? `${year}-${month}-${day}` : null;
};

/** "47:23" → [47, 23]. */
const pair = (s: string): [number, number] | null => {
  const found = s.trim().match(/^(\d+)\s*:\s*(\d+)$/);
  return found ? [Number(found[1]), Number(found[2])] : null;
};

/**
 * The league dropdowns of a tournament page: teams pages ("/teams/2613") and schedules
 * ("/schedule/mixed-14358-gruppenphase"), joined by the league's name.
 */
export function parseLeagueNav(html: string, tournamentSlug: string): LeagueNav[] {
  const $ = load(html);
  const base = `/tournaments/${tournamentSlug}/`;
  const teams = new Map<string, string>();
  const schedules = new Map<string, string>();
  $('rg-navigation-dropdown-item').each((_index, element) => {
    const href = $(element).attr('href') ?? '';
    const name = $(element).text().trim();
    if (!name || !href.startsWith(base)) return;
    const page = href.slice(base.length);
    const teamsPageId = page.match(/^teams\/(\d+)$/)?.[1];
    const scheduleSlug = page.match(/^schedule\/([a-z0-9-]+)$/)?.[1];
    if (teamsPageId && !teams.has(name)) teams.set(name, teamsPageId);
    if (scheduleSlug && !schedules.has(name)) schedules.set(name, scheduleSlug);
  });
  return [...teams.entries()].map(([name, teamsPageId]) => ({
    name,
    teamsPageId,
    scheduleSlug: schedules.get(name) ?? null,
  }));
}

/** The match-day tabs of a schedule page ("?type=games&group_id=76368&md=110"). */
export function parseScheduleNav(html: string): ScheduleNav {
  const $ = load(html);
  let groupId: string | null = null;
  const numbers = new Map<string, number>(); // match day id → its number
  $('a[href*="type=games"][href*="md="]').each((_index, element) => {
    const href = $(element).attr('href') ?? '';
    if (href.includes('md_group=')) return;
    const matchDayId = href.match(/[?&]md=(\d+)/)?.[1];
    if (!matchDayId || numbers.has(matchDayId)) return;
    groupId ??= href.match(/[?&]group_id=(\d+)/)?.[1] ?? null;
    // The tab reads "3. Spieltag"; without a number its position counts.
    const tabNumber = $(element).text().trim().match(/^\d+/)?.[0];
    numbers.set(matchDayId, tabNumber ? Number(tabNumber) : numbers.size + 1);
  });
  return { groupId, matchDays: [...numbers.entries()].map(([id, number]) => ({ id, number })) };
}

/** Ids of all groups of the shown match day; only one of them is rendered per page. */
export function parseMdGroupIds(html: string): string[] {
  const $ = load(html);
  const ids: string[] = [];
  $('.md-group-container').each((_index, element) => {
    const id = ($(element).attr('class') ?? '').match(/md-group-(\d+)/)?.[1];
    if (id && !ids.includes(id)) ids.push(id);
  });
  return ids;
}

/** One match-day group with its encounters, or null when the page did not render it. */
export function parseMdGroup(html: string, groupId: string): ScrapedMdGroup | null {
  const $ = load(html);
  const group = $(`.md-group-container.md-group-${groupId}`).first();
  if (group.length === 0 || group.find('.md-group-header').length === 0) return null;

  const encounters: ScrapedEncounter[] = [];
  group.find('rg-game-card[data-game-id]').each((_index, element) => {
    const card = $(element);
    const sides = sidesOf(card);
    const team1 = encounterTeam(sides.eq(0));
    const team2 = encounterTeam(sides.eq(1));
    if (sides.length !== 2 || !team1 || !team2) return;
    const scores = card.children('.scores');
    encounters.push({
      gameId: card.attr('data-game-id')!,
      team1,
      team2,
      boards: scorePair(scores.children('.set[set="summary"]').first()),
      sets: scorePair(scores.children('.set[set=""]').first()),
      winner: winnerOf(sides),
    });
  });

  return {
    id: groupId,
    name: group.find('.md-group-name').first().text().trim() || null,
    date: isoDate(group.find('.md-group-date').first().text()),
    city: group.find('.md-group-city').first().text().trim().split('\n')[0].trim() || null,
    encounters,
  };
}

const encounterTeam = (side: Html): EncounterTeam | null => {
  const link = side.find('a.details').first();
  const ids = teamInfo(link);
  if (!ids) return null;
  return {
    ...ids,
    name: link.find('.name').first().text().trim(),
    logoUrl: link.find('img').first().attr('src') ?? null,
  };
};

export interface ScrapedGame {
  gameId: string;
  /** "Open 1", "Women", "Mixed 2" … */
  discipline: string | null;
  /** Each side's pair: its playerzone team version id (get-team-info gives its players) and "Name/Name". */
  pair1: { id: string; name: string } | null;
  pair2: { id: string; name: string } | null;
  /** Points per set from side 1's view, e.g. [[17, 13], [17, 15]]; empty while not played. */
  sets: [number, number][];
  winner: 1 | 2 | null;
}

/** The single games of one encounter, from the html of `/ajax/get-subgames/<id>`. */
export function parseGames(html: string): ScrapedGame[] {
  const $ = load(html);
  const games: ScrapedGame[] = [];
  $('rg-game-card[variant="subgame"][data-game-id]').each((_index, element) => {
    const card = $(element);
    const sides = sidesOf(card);
    games.push({
      gameId: card.attr('data-game-id')!,
      discipline: card.children('[slot="tags"]').text().trim() || null,
      pair1: gamePair(sides.eq(0)),
      pair2: gamePair(sides.eq(1)),
      sets: card
        .children('.scores')
        .children('.set')
        .toArray()
        .map((set) => scorePair($(set)))
        .filter((points) => points !== null),
      winner: winnerOf(sides),
    });
  });
  return games;
}

const gamePair = (side: Html): ScrapedGame['pair1'] => {
  const link = side.find('a.details').first();
  const ids = teamInfo(link);
  return ids && { id: ids.teamVersionId, name: link.find('.name').first().text().trim() };
};

/** The league table of a schedule's `?type=ranking` page. */
export function parseStandings(html: string): ScrapedStanding[] {
  const $ = load(html);
  const rows: ScrapedStanding[] = [];
  $('.phase-table-row').each((_index, element) => {
    const row = $(element);
    const cellText = (selector: string) => row.find(selector).first().text();
    const teamLink = row.find('.team-name a').first();
    const ids = teamInfo(teamLink);
    const position = num(cellText('.cell-pos'));
    const record = cellText('.cell-record')
      .trim()
      .match(/^(\d+)-(\d+)-(\d+)$/);
    const sets = pair(cellText('.cell-sets'));
    const points = pair(cellText('.cell-points'));
    if (!ids || position === null || !record || !sets || !points) return;
    const [, wins, draws, losses] = record.map(Number);
    rows.push({
      position,
      team: { ...ids, name: teamLink.text().trim(), logoUrl: row.find('img.team-logo').first().attr('src') ?? null },
      wins,
      draws,
      losses,
      setsFor: sets[0],
      setsAgainst: sets[1],
      pointsFor: points[0],
      pointsAgainst: points[1],
    });
  });
  return rows;
}
