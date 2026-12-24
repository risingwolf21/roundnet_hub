import { matchCost } from './matchCosts';
import { buildPlayerBlocks, PlayerBlock } from './playerBlocks';
import { historyStats } from './rounds';
import { Draw, GenderMode, Level, Match, Team } from './types';

/**
 * Builds the matches (2 vs 2) of one round:
 *
 * 1. Players tied together by a fixed team or fixed opponents become one block (playerBlocks.ts).
 * 2. Whoever played most today sits out, when there are more players than places.
 * 3. Many random drafts sort everyone else into groups of four, and each group into its two best teams.
 * 4. Every draft gets a cost (matchCosts.ts), and one of the cheapest is picked. So each draw differs, while
 *    partners, opponents and sit-outs rotate over the day.
 */

export const PLAYERS_PER_MATCH = 4;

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
  /** Number of random drafts to choose from. */
  iterations?: number;
  random?: () => number;
}

/** Drafts that cost at most this much more than the cheapest one are good enough to be picked too. */
const GOOD_ENOUGH = { points: 25, share: 0.05 };

export function generateRound(options: GenerateOptions): Draw {
  const { level, genderMode = 'any', history = [], pinned = [], iterations = 300, random = Math.random } = options;
  const playersById = new Map(options.players.map((player) => [player.id, player]));
  const rating = (id: string) => playersById.get(id)?.rating ?? 1000;
  const isWoman = (id: string) => playersById.get(id)?.gender === 'w';
  const stats = historyStats(history);

  const pinnedIds = new Set(pinned.flat(2));
  const drawable = options.players.map((player) => player.id).filter((id) => !pinnedIds.has(id));
  const { blocks, fixedTeams, opponents } = buildPlayerBlocks(
    drawable,
    options.fixedTeams ?? [],
    options.opponents ?? []
  );

  const bench = pickBench({
    drawable,
    blocks,
    freeCourts: Math.max(0, (options.maxCourts ?? Infinity) - pinned.length),
    mustPlay: new Set(options.mustPlay),
    gamesToday: stats.games,
    random,
  });
  const benchIds = new Set(bench);
  const isPlaying = (id: string) => !benchIds.has(id);
  const playing = drawable.filter(isPlaying);
  // A block sits out or plays as a whole, so its first player speaks for all.
  const playingBlocks = blocks.filter(({ ids }) => isPlaying(ids[0]));

  const createDraft = () => {
    const groups = draftGroups({ playing, blocks: playingBlocks, level, genderMode, rating, isWoman, random });
    const matches = groups.map((group) =>
      bestSplit(group, {
        fixedTeams,
        opponents,
        costOf: (match) => matchCost(match, { level, genderMode, stats, rating, isWoman }),
      })
    );
    return { matches: matches.map(({ match }) => match), cost: sum(matches.map(({ cost }) => cost)) };
  };

  const drafts = Array.from({ length: playing.length >= PLAYERS_PER_MATCH ? iterations : 1 }, createDraft);
  const lowestCost = Math.min(...drafts.map((draft) => draft.cost));
  const goodDrafts = drafts.filter(
    (draft) => draft.cost <= lowestCost + GOOD_ENOUGH.points + lowestCost * GOOD_ENOUGH.share
  );
  const picked = goodDrafts[Math.floor(random() * goodDrafts.length)];

  return { matches: [...pinned, ...picked.matches], bench };
}

/** Who sits out: single players first, those who must play and those with few games today last. */
const pickBench = ({
  drawable,
  blocks,
  freeCourts,
  mustPlay,
  gamesToday,
  random,
}: {
  drawable: string[];
  blocks: PlayerBlock[];
  freeCourts: number;
  mustPlay: Set<string>;
  gamesToday: Map<string, number>;
  random: () => number;
}) => {
  const benchSize = Math.max(drawable.length % PLAYERS_PER_MATCH, drawable.length - PLAYERS_PER_MATCH * freeCourts);

  const blockedIds = new Set(blocks.flatMap((block) => block.ids));
  const singles = drawable
    .filter((id) => !blockedIds.has(id))
    .map((id) => ({ id, mustPlay: mustPlay.has(id), games: gamesToday.get(id) ?? 0, tieBreak: random() }))
    .sort((a, b) => Number(a.mustPlay) - Number(b.mustPlay) || b.games - a.games || b.tieBreak - a.tieBreak);
  const bench = singles.slice(0, benchSize).map(({ id }) => id);

  // Only if places are still missing: whole blocks, fixed teams first and those with opponents last.
  const shuffled = (wanted: PlayerBlock[]) => [...wanted].sort(() => random() - 0.5);
  const teams = blocks.filter((block) => block.kind === 'fixedTeam');
  const candidates = [
    ...shuffled(teams.filter((block) => block.ids.length === 2)),
    ...shuffled(blocks.filter((block) => block.kind === 'opponents')),
    ...shuffled(teams.filter((block) => block.ids.length > 2)),
  ];
  for (const { ids } of candidates) {
    if (bench.length + ids.length <= benchSize) bench.push(...ids);
  }
  return bench;
};

/** A single player or a block, placed into a group of four as a whole. */
type Unit = { kind: PlayerBlock['kind'] | 'single'; ids: string[]; sortValue: number };

/** How far ratings are shaken at most for a homogeneous draft, as a share of their standard deviation. */
const MAX_RATING_NOISE = 0.9;

/** One random way to sort the playing players into groups of four. */
const draftGroups = ({
  playing,
  blocks,
  level,
  genderMode,
  rating,
  isWoman,
  random,
}: {
  playing: string[];
  blocks: PlayerBlock[];
  level: Level;
  genderMode: GenderMode;
  rating: (id: string) => number;
  isWoman: (id: string) => boolean;
  random: () => number;
}) => {
  // Homogeneous: sorted by rating, a little shaken so that drafts differ. Mixed: any order.
  const isHomogeneous = level === 'homogeneous';
  const noise = isHomogeneous ? random() * MAX_RATING_NOISE * standardDeviation(playing.map(rating)) : 0;
  const sortValueOf = (ids: string[]) =>
    isHomogeneous ? average(ids.map(rating)) + (random() * 2 - 1) * noise : random();

  const blockedIds = new Set(blocks.flatMap((block) => block.ids));
  const singles = playing
    .filter((id) => !blockedIds.has(id))
    .map((id): Unit => ({ kind: 'single', ids: [id], sortValue: sortValueOf([id]) }))
    .sort((a, b) => b.sortValue - a.sortValue);

  const units = orderByGender(singles, genderMode, isWoman);
  for (const block of blocks) {
    const unit: Unit = { ...block, sortValue: sortValueOf(block.ids) };
    const position = units.findIndex((other) => other.sortValue < unit.sortValue);
    units.splice(position < 0 ? units.length : position, 0, unit);
  }
  return fillGroups(units);
};

/** Separate: all men, then all women. Mixed: two men, two women, and so on, so that a group has both. */
const orderByGender = (singles: Unit[], genderMode: GenderMode, isWoman: (id: string) => boolean) => {
  if (genderMode === 'any') return [...singles];

  const men = singles.filter((unit) => !isWoman(unit.ids[0]));
  const women = singles.filter((unit) => isWoman(unit.ids[0]));
  if (genderMode === 'separate') return [...men, ...women];

  const alternating: Unit[] = [];
  while (men.length || women.length) alternating.push(...men.splice(0, 2), ...women.splice(0, 2));
  return alternating;
};

/** Fills groups of four in order; a block that does not fit waits for the next group. */
const fillGroups = (units: Unit[]) => {
  const waiting = [...units];
  const groups: string[][] = [];
  let group: Unit[] = [];
  const groupIds = () => group.flatMap((unit) => unit.ids);

  const fits = (unit: Unit) => groupIds().length + unit.ids.length <= PLAYERS_PER_MATCH;
  // A fixed team and an opponent pair in one group would force the opponents into one team.
  const clashes = (unit: Unit) =>
    unit.kind !== 'single' && group.some((other) => other.kind !== 'single' && other.kind !== unit.kind);

  while (waiting.length) {
    let next = waiting.findIndex((unit) => fits(unit) && !clashes(unit));
    if (next < 0) next = waiting.findIndex(fits);
    group.push(...waiting.splice(next, 1));
    if (groupIds().length === PLAYERS_PER_MATCH) {
      groups.push(groupIds());
      group = [];
    }
  }
  return groups;
};

/** The cheapest of the three ways to split four players into two teams; fixed teams stay together, opponents apart. */
const bestSplit = (
  group: string[],
  { fixedTeams, opponents, costOf }: { fixedTeams: Team[]; opponents: Team[]; costOf: (match: Match) => number }
): { match: Match; cost: number } => {
  const [a, b, c, d] = group;
  // prettier-ignore
  const splits: Match[] = [
    [[a, b], [c, d]],
    [[a, c], [b, d]],
    [[a, d], [b, c]],
  ];
  const areTeammates = (match: Match, [one, other]: Team) =>
    match.some((team) => team.includes(one) && team.includes(other));
  const allowed = splits.filter(
    (match) =>
      fixedTeams.every((team) => !group.includes(team[0]) || areTeammates(match, team)) &&
      opponents.every((pair) => !group.includes(pair[0]) || !areTeammates(match, pair))
  );

  return (allowed.length ? allowed : splits)
    .map((match) => ({ match, cost: costOf(match) }))
    .reduce((cheapest, split) => (split.cost < cheapest.cost ? split : cheapest));
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

const average = (values: number[]) => sum(values) / Math.max(1, values.length);

/** Never 0, so that equal ratings are still shaken a little. */
const standardDeviation = (values: number[]) => {
  const mean = average(values);
  return Math.sqrt(average(values.map((value) => (value - mean) ** 2))) || 1;
};
