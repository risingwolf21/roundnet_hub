/** The score of one set, as in the match lists ("21:15"). */
export type SetScore = { a: string; b: string; aWon: boolean };

export type TeamSide = 'a' | 'b';

/** "21:15, 18:21" → one entry per set. */
export const parseSetScores = (scores: string | null): SetScore[] => {
  const sets = (scores ?? '').split(',').filter((set) => set.trim());
  return sets.map((set) => {
    const [a, b] = set.trim().split(':');
    return { a, b, aWon: Number(a) > Number(b) };
  });
};

/** The team that won more sets; null for a draw or without sets. */
export const winnerOf = (sets: SetScore[]): TeamSide | null => {
  const setsOfA = sets.filter((set) => set.aWon).length;
  return teamWithMore(setsOfA, sets.length - setsOfA);
};

export const teamWithMore = (setsOfA: number, setsOfB: number): TeamSide | null => {
  if (setsOfA > setsOfB) return 'a';
  if (setsOfB > setsOfA) return 'b';
  return null;
};
