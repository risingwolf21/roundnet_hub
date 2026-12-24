export type Level = 'homogeneous' | 'mixed';
export type GenderMode = 'any' | 'mixed' | 'separate';

/** Two player ids. */
export type Team = [string, string];
export type Match = [Team, Team];

export type Draw = {
  matches: Match[];
  /** Ids of the players who sit out. */
  bench: string[];
};
