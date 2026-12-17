import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/** Start level of a player without an index (guests, users without player data), as in the index rework (PR 205). */
export type StartLevel = 'beginner' | 'intermediate' | 'advanced';

export const START_LEVELS: StartLevel[] = ['beginner', 'intermediate', 'advanced'];
export const DEFAULT_START_LEVEL: StartLevel = 'intermediate';

export type StartLevelIndexes = Record<StartLevel, number>;

/** Linear-interpolated percentile (like Postgres percentile_cont) of sorted values. */
function percentile(sorted: number[], p: number): number {
  const pos = (sorted.length - 1) * p;
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (pos - lower);
}

/** Start index per level: the 25th / 50th / 75th percentile of this community's RG indexes; 1000 without any. */
export function startLevelIndexes(rgIndexes: number[]): StartLevelIndexes {
  if (!rgIndexes.length) return { beginner: 1000, intermediate: 1000, advanced: 1000 };
  const sorted = [...rgIndexes].sort((a, b) => a - b);
  return {
    beginner: Math.round(percentile(sorted, 0.25)),
    intermediate: Math.round(percentile(sorted, 0.5)),
    advanced: Math.round(percentile(sorted, 0.75)),
  };
}

export const useStartLevelIndexes = () =>
  useQuery({
    queryKey: ['games', 'startLevelIndexes'],
    queryFn: async () => {
      const result = await supabase
        .schema('games')
        .from('players')
        .select('rg_index')
        .not('rg_index', 'is', null)
        .throwOnError();
      return startLevelIndexes((result.data ?? []).map((p) => Number(p.rg_index)).filter((n) => n > 0));
    },
    staleTime: 60 * 60 * 1000,
  });
