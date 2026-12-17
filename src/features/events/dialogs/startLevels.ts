/** Start level of a player without an index (guests, users without player data), as in the index rework (PR 205). */
export type StartLevel = 'beginner' | 'intermediate' | 'advanced';

export const START_LEVELS: StartLevel[] = ['beginner', 'intermediate', 'advanced'];
export const DEFAULT_START_LEVEL: StartLevel = 'intermediate';

export type StartLevelIndexes = Record<StartLevel, number>;
