/** RG divisions a player without an RG index picks as their start level (values live in games.division_value). */
export const START_LEVELS = ['basic', 'intermediate', 'advanced', 'contender'] as const;
export type StartLevel = (typeof START_LEVELS)[number];
