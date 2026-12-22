/**
 * Builds the matches (2 vs 2) of one round. Many random drafts are scored and one of the best is picked,
 * so every draw differs while partners, opponents and sit-outs rotate across the rounds of the day.
 */

export type Level = 'homogeneous' | 'mixed';
export type GenderMode = 'any' | 'mixed' | 'separate';
export type Team = [string, string];
export type Match = [Team, Team];

export interface GenPlayer {
  id: string;
  rating: number;
  /** 'w' for women, anything else counts as open/men. */
  gender: string;
}

export interface GenerateOptions {
  players: GenPlayer[];
  level: Level;
  genderMode?: GenderMode;
  /** Saved rounds of the day, oldest first. */
  history?: Match[][];
  /** Players who must not sit out this round. */
  mustPlay?: string[];
  fixedTeams?: Team[];
  /**
   * Pairs who play against each other (same match, opposite teams) and never sit out. One of them may be in a
   * fixed team (that team then plays against the other); a pair inside one or across two fixed teams is ignored.
   */
  opponents?: Team[];
  /** Matches kept as they are. */
  pinned?: Match[];
  /** Most matches at once (one per net, pinned ones included); everyone else sits out. Unset = no limit. */
  maxCourts?: number;
  iterations?: number;
  random?: () => number;
}

export interface Draw {
  matches: Match[];
  bench: string[];
}

const W = { balance: 1, spread: 0.5, partner: 250, lastPartner: 250, opponent: 30, gender: 400 };

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

const inc = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);

/** How often each player played, and with or against whom, in the given rounds. */
export function historyStats(history: Match[][]) {
  const partners = new Map<string, number>();
  const opponents = new Map<string, number>();
  const games = new Map<string, number>();
  const lastPartners = new Set<string>();
  history.forEach((round, i) =>
    round.forEach(([a, b]) => {
      for (const team of [a, b]) {
        inc(partners, pairKey(...team));
        if (i === history.length - 1) lastPartners.add(pairKey(...team));
        team.forEach((p) => inc(games, p));
      }
      for (const x of a) for (const y of b) inc(opponents, pairKey(x, y));
    })
  );
  return { partners, opponents, games, lastPartners };
}

/** One player, a fixed team (with its players' fixed opponents) or an opponent pair, placed into a group of four together. */
type Unit = { ids: string[]; key: number; women: number; kind: 'single' | 'fixed' | 'opponents' };

export function generateRound(options: GenerateOptions): Draw {
  const {
    level,
    genderMode = 'any',
    history = [],
    mustPlay = [],
    pinned = [],
    maxCourts = Infinity,
    iterations = 300,
    random = Math.random,
  } = options;

  const byId = new Map(options.players.map((p) => [p.id, p]));
  const rating = (id: string) => byId.get(id)?.rating ?? 1000;
  const isWoman = (id: string) => byId.get(id)?.gender === 'w';
  const stats = historyStats(history);

  const inPinned = new Set(pinned.flat(2));
  const free = options.players.map((p) => p.id).filter((id) => !inPinned.has(id));
  const freeSet = new Set(free);
  const fixedTeams = (options.fixedTeams ?? []).filter(([a, b]) => a !== b && freeSet.has(a) && freeSet.has(b));
  const fixedOf = new Map<string, Team>();
  fixedTeams.forEach((t) => t.forEach((p) => fixedOf.set(p, t)));
  const opponents: Team[] = [];
  const opponentOf = new Map<string, Team>();
  // Players who go into a group together: a fixed team plus its players' opponents, or an opponent pair.
  const groupOf = new Map<string, string[]>();
  const fixedGroups: string[][] = fixedTeams.map((t) => [...t]);
  fixedGroups.forEach((g) => g.forEach((p) => groupOf.set(p, g)));
  const opponentGroups: string[][] = [];
  for (const pair of options.opponents ?? []) {
    const [a, b] = pair;
    if (a === b || !freeSet.has(a) || !freeSet.has(b) || [a, b].some((p) => opponentOf.has(p))) continue;
    if (fixedOf.has(a) && fixedOf.has(b)) continue;
    opponents.push(pair);
    pair.forEach((p) => opponentOf.set(p, pair));
    const host = groupOf.get(a) ?? groupOf.get(b);
    if (host) {
      const other = host.includes(a) ? b : a;
      host.push(other);
      groupOf.set(other, host);
    } else {
      const g = [a, b];
      opponentGroups.push(g);
      g.forEach((p) => groupOf.set(p, g));
    }
  }

  // --- who sits out: players with the most games today first, never someone who must play if avoidable
  const benchCount = Math.max(free.length % 4, free.length - 4 * Math.max(0, maxCourts - pinned.length));
  const must = new Set(mustPlay);
  const order = (ids: string[]) =>
    ids
      .map((id) => ({ id, k: [must.has(id) ? 0 : 1, stats.games.get(id) ?? 0, random()] }))
      .sort((x, y) => y.k[0] - x.k[0] || y.k[1] - x.k[1] || y.k[2] - x.k[2])
      .map((x) => x.id);
  const bench = order(free.filter((id) => !groupOf.has(id))).slice(0, benchCount);
  // Fixed teams sit out together; opponent pairs only when there is no other way.
  const shuffled = (gs: string[][]) => [...gs].sort(() => random() - 0.5);
  const fixedTeamsOnly = fixedGroups.filter((g) => g.length === 2);
  const withOpponents = fixedGroups.filter((g) => g.length > 2);
  for (const g of [...shuffled(fixedTeamsOnly), ...shuffled(opponentGroups), ...shuffled(withOpponents)]) {
    if (bench.length + g.length <= benchCount) bench.push(...g);
  }
  const benchSet = new Set(bench);
  const playing = free.filter((id) => !benchSet.has(id));
  const playingFixed = fixedTeams.filter(([a]) => !benchSet.has(a));
  const playingOpponents = opponents.filter(([a]) => !benchSet.has(a));

  const avg = (ids: string[]) => ids.reduce((s, id) => s + rating(id), 0) / ids.length;
  const ratings = playing.map(rating);
  const mean = ratings.reduce((s, r) => s + r, 0) / Math.max(1, ratings.length);
  const sd = Math.sqrt(ratings.reduce((s, r) => s + (r - mean) ** 2, 0) / Math.max(1, ratings.length)) || 1;

  const teamCost = (t: Team) => {
    const key = pairKey(...t);
    let cost = (stats.partners.get(key) ?? 0) * W.partner + (stats.lastPartners.has(key) ? W.lastPartner : 0);
    const women = t.filter(isWoman).length;
    if (genderMode === 'mixed' && women !== 1) cost += W.gender;
    if (genderMode === 'separate' && women === 1) cost += W.gender;
    return cost;
  };

  const matchCost = ([a, b]: Match) => {
    let cost = Math.abs(avg(a) - avg(b)) * W.balance + teamCost(a) + teamCost(b);
    if (level === 'homogeneous') {
      const rs = [...a, ...b].map(rating);
      cost += (Math.max(...rs) - Math.min(...rs)) * W.spread;
    }
    if (genderMode === 'separate' && a.filter(isWoman).length !== b.filter(isWoman).length) cost += W.gender;
    for (const x of a) for (const y of b) cost += (stats.opponents.get(pairKey(x, y)) ?? 0) * W.opponent;
    return cost;
  };

  /** Best of the three ways to split four players into two teams; fixed teams stay together, opponents apart. */
  const split = (g: string[]): { match: Match; cost: number } => {
    const [p, q, r, s] = g;
    const options: Match[] = [
      [
        [p, q],
        [r, s],
      ],
      [
        [p, r],
        [q, s],
      ],
      [
        [p, s],
        [q, r],
      ],
    ];
    const together = (m: Match, x: string, y: string) => m.some((t) => t.includes(x) && t.includes(y));
    const valid = options.filter(
      (m) =>
        playingFixed.every(([x, y]) => !g.includes(x) || together(m, x, y)) &&
        playingOpponents.every(([x, y]) => !g.includes(x) || !together(m, x, y))
    );
    return (valid.length ? valid : options)
      .map((match) => ({ match, cost: matchCost(match) }))
      .reduce((best, x) => (x.cost < best.cost ? x : best));
  };

  const draft = () => {
    const noise = level === 'homogeneous' ? random() * 0.9 * sd : 0;
    const keyOf = (ids: string[]) => (level === 'homogeneous' ? avg(ids) + (random() * 2 - 1) * noise : random());
    const singles: Unit[] = playing
      .filter((id) => !groupOf.has(id))
      .map((id) => ({ ids: [id], key: keyOf([id]), women: isWoman(id) ? 1 : 0, kind: 'single' as const }))
      .sort((x, y) => y.key - x.key);

    let seq: Unit[];
    if (genderMode === 'any') {
      seq = singles;
    } else {
      const men = singles.filter((u) => !u.women);
      const women = singles.filter((u) => u.women);
      if (genderMode === 'separate') {
        seq = [...men, ...women];
      } else {
        seq = [];
        while (men.length || women.length) seq.push(...men.splice(0, 2), ...women.splice(0, 2));
      }
    }
    // Fixed teams (with their opponents) and opponent pairs go into one group of four as a unit.
    const pairs = [
      ...fixedGroups.filter(([a]) => !benchSet.has(a)).map((team) => ({ team, kind: 'fixed' as const })),
      ...opponentGroups.filter(([a]) => !benchSet.has(a)).map((team) => ({ team, kind: 'opponents' as const })),
    ];
    for (const { team, kind } of pairs) {
      const unit: Unit = { ids: [...team], key: keyOf(team), women: team.filter(isWoman).length, kind };
      const at = seq.findIndex((u) => u.key < unit.key);
      seq.splice(at < 0 ? seq.length : at, 0, unit);
    }

    // Fill groups of four in order; a pair that does not fit waits for the next group.
    // A fixed team and an opponent pair can't share a group (the opponents would end up as one team).
    const groups: string[][] = [];
    let group: string[] = [];
    let kinds = new Set<Unit['kind']>();
    const clash = (u: Unit) =>
      (u.kind === 'fixed' && kinds.has('opponents')) || (u.kind === 'opponents' && kinds.has('fixed'));
    while (seq.length) {
      const fits = (u: Unit) => group.length + u.ids.length <= 4;
      let i = seq.findIndex((u) => fits(u) && !clash(u));
      if (i < 0) i = seq.findIndex(fits);
      const unit = seq.splice(i, 1)[0];
      group.push(...unit.ids);
      kinds.add(unit.kind);
      if (group.length === 4) {
        groups.push(group);
        group = [];
        kinds = new Set();
      }
    }

    const matches = groups.map(split);
    return { matches: matches.map((m) => m.match), cost: matches.reduce((s, m) => s + m.cost, 0) };
  };

  const drafts = Array.from({ length: playing.length >= 4 ? iterations : 1 }, draft);
  const best = Math.min(...drafts.map((d) => d.cost));
  const good = drafts.filter((d) => d.cost <= best + 25 + best * 0.05);
  const pick = good[Math.floor(random() * good.length)];

  return { matches: [...pinned, ...pick.matches], bench };
}

/** Team average, and the difference between the two teams. */
export function matchStats([a, b]: Match, rating: (id: string) => number) {
  const ra = (rating(a[0]) + rating(a[1])) / 2;
  const rb = (rating(b[0]) + rating(b[1])) / 2;
  return { average: Math.round((ra + rb) / 2), delta: Math.round(Math.abs(ra - rb)) };
}

/**
 * Splits the saved games of an event into rounds: games created within two minutes of the previous
 * one belong to the same round (the dialog saves a round in one go).
 */
export function roundsFromGames(games: { created_at: string; teams: Match }[]): Match[][] {
  const sorted = [...games].sort((x, y) => x.created_at.localeCompare(y.created_at));
  const rounds: Match[][] = [];
  let last = -Infinity;
  for (const g of sorted) {
    const at = new Date(g.created_at).getTime();
    if (at - last > 2 * 60_000) rounds.push([]);
    rounds[rounds.length - 1].push(g.teams);
    last = at;
  }
  return rounds;
}
