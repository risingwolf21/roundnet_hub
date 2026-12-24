import type { useMatch } from '@/tanstack/games';
import { teamWithMore } from '../setScores';

export type Match = NonNullable<ReturnType<typeof useMatch>['data']>;

/** One of the four players: guests have no user, deleted accounts may have neither. */
export type MatchPlayer = { player: Player | null; user: User | null };

export const playerName = ({ player, user }: MatchPlayer) => user?.name ?? player?.display_name ?? '';

export const isUser = ({ player, user }: MatchPlayer, userId: string) =>
  player?.linked_user_id === userId || user?.id === userId;

export const teamsOf = (match: Match): { teamA: MatchPlayer[]; teamB: MatchPlayer[] } => ({
  teamA: [match.player_1a, match.player_2a],
  teamB: [match.player_1b, match.player_2b],
});

/** The played sets in order, who won, and the spezi points, which are stored as a set of their own. */
export const resultOf = (match: Match) => {
  const allSets = [...match.sets].sort((first, second) => first.set_number - second.set_number);
  const sets = allSets.filter((set) => set.type !== 'spezi');
  const setsOfA = sets.filter((set) => set.team_a_score > set.team_b_score).length;
  const setsOfB = sets.filter((set) => set.team_a_score < set.team_b_score).length;
  return {
    sets,
    speziSet: allSets.find((set) => set.type === 'spezi'),
    setsOfA,
    setsOfB,
    winner: teamWithMore(setsOfA, setsOfB),
  };
};
