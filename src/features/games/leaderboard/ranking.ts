import type { useRanking } from '@/tanstack/games';

export type RankingEntry = NonNullable<ReturnType<typeof useRanking>['data']>[number];

/** Older accounts have a player id equal to the user id, newer ones are linked. */
export const isEntryOf = (entry: RankingEntry, userId: string) =>
  entry.linked_user_id === userId || entry.player_id === userId;
