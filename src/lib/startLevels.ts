/** Beginner (no tournament yet) and RG divisions a player without an RG index starts from (values live in games.division_value). */
export const START_LEVELS = ['beginner', 'basic', 'intermediate', 'advanced', 'contender'] as const;
export type StartLevel = (typeof START_LEVELS)[number];

/** Start index without RG index and division (games.division_value). */
export const DEFAULT_START_INDEX = 1200;

/** The same for women: `womenGap` is the gap at a women index of 1350, 40 less per 100 points below (games.start_index). */
export const womenDefaultStartIndex = (womenGap: number) =>
  Math.round(DEFAULT_START_INDEX - Math.max(0, womenGap + 0.4 * (DEFAULT_START_INDEX - 1350)));
