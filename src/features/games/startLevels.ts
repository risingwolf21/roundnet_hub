/** RG divisions a player without an RG index starts from (values live in games.division_value). */
export const START_LEVELS = ['basic', 'intermediate', 'advanced', 'contender'] as const;
export type StartLevel = (typeof START_LEVELS)[number];
export const DEFAULT_START_LEVEL: StartLevel = 'intermediate';

/** Start index of each level for open players and for women (minus the women gap), from games.start_levels(). */
export type StartLevelIndexes = Record<StartLevel, { open: number; women: number }>;

export const startIndexOf = (levels: StartLevelIndexes, level: StartLevel, gender: string) =>
  levels[level][gender === 'w' ? 'women' : 'open'];
