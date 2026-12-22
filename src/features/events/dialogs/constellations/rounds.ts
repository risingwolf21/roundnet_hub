import { Match } from './types';

// Reading rounds that were already drawn or played.

/** The same key for a pair of players in either order. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export type HistoryStats = ReturnType<typeof historyStats>;

/** How often each player played, and with or against whom, in the given rounds. */
export function historyStats(history: Match[][]) {
  const partners = new Map<string, number>();
  const opponents = new Map<string, number>();
  const games = new Map<string, number>();
  const lastPartners = new Set<string>();

  history.forEach((round, index) => {
    const isLastRound = index === history.length - 1;
    for (const [teamA, teamB] of round) {
      for (const team of [teamA, teamB]) {
        countUp(partners, pairKey(...team));
        if (isLastRound) lastPartners.add(pairKey(...team));
        team.forEach((id) => countUp(games, id));
      }
      for (const playerA of teamA) for (const playerB of teamB) countUp(opponents, pairKey(playerA, playerB));
    }
  });
  return { partners, opponents, games, lastPartners };
}

const countUp = (counts: Map<string, number>, key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);

/** Average rating of a match, and the difference between its two teams. */
export function matchStats([teamA, teamB]: Match, rating: (id: string) => number) {
  const averageA = (rating(teamA[0]) + rating(teamA[1])) / 2;
  const averageB = (rating(teamB[0]) + rating(teamB[1])) / 2;
  return { average: Math.round((averageA + averageB) / 2), delta: Math.round(Math.abs(averageA - averageB)) };
}

/** The dialog saves a round in one go, so a longer pause than this means a new round. */
const MAX_PAUSE_WITHIN_ROUND_MS = 2 * 60_000;

/** Splits the saved games of an event into the rounds they were saved in. */
export function roundsFromGames(games: { created_at: string; teams: Match }[]): Match[][] {
  const oldestFirst = [...games].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const rounds: Match[][] = [];
  let previousTime = -Infinity;
  for (const game of oldestFirst) {
    const time = new Date(game.created_at).getTime();
    if (time - previousTime > MAX_PAUSE_WITHIN_ROUND_MS) rounds.push([]);
    rounds[rounds.length - 1].push(game.teams);
    previousTime = time;
  }
  return rounds;
}
