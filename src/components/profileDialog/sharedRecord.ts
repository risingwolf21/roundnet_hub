import type { usePlayerMatches } from '@/tanstack/games';

type Match = NonNullable<ReturnType<typeof usePlayerMatches>['data']>[number];

export type SharedRecord = { wins: number; draws: number; losses: number; total: number; rate: number };

/**
 * How often a player won, drew and lost in the given matches of someone (as their partner or opponent).
 * Only rated and finished matches count; null when there are none.
 */
export const sharedRecord = (playerId: string, matches: Match[]): SharedRecord | null => {
  const shared = matches.filter(
    (match) => match.rated && match.winner_side && (playsInTeamA(playerId, match) || playsInTeamB(playerId, match))
  );
  if (shared.length === 0) return null;

  const draws = shared.filter((match) => match.winner_side === 'draw').length;
  const wins = shared.filter((match) => {
    const ownTeam = playsInTeamA(playerId, match) ? 'team_a' : 'team_b';
    return match.winner_side === ownTeam;
  }).length;
  return {
    wins,
    draws,
    losses: shared.length - wins - draws,
    total: shared.length,
    rate: Math.round((wins / shared.length) * 100),
  };
};

const playsInTeamA = (playerId: string, match: Match) => [match.team_a_p1, match.team_a_p2].includes(playerId);
const playsInTeamB = (playerId: string, match: Match) => [match.team_b_p1, match.team_b_p2].includes(playerId);
