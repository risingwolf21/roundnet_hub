/** RG divisions a player without an RG index starts from (values live in games.division_value). */
export const START_LEVELS = ['basic', 'intermediate', 'advanced', 'contender'] as const;
export type StartLevel = (typeof START_LEVELS)[number];

/** Start index without RG index and division (games.division_value); women start the women gap lower. */
export const DEFAULT_START_INDEX = 1200;
