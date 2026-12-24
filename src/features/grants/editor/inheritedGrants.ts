import type { useUserEffectiveGrants } from '@/tanstack/grants';

type EffectiveGrants = NonNullable<ReturnType<typeof useUserEffectiveGrants>['data']>;

/** For each key, the groups a user has it from. */
export type Via = Map<string, string[]>;

/** The grants a user has through groups; they are shown, but cannot be changed here. */
export function inheritedGrants(effective: EffectiveGrants) {
  const permissions: Via = new Map();
  const features: Via = new Map();
  const groups = new Set<string>();
  for (const { source, kind, key, group_name } of effective) {
    if (source !== 'group') continue;
    const via = kind === 'perm' ? permissions : features;
    via.set(key, [...(via.get(key) ?? []), group_name ?? '']);
    if (group_name) groups.add(group_name);
  }
  return { permissions, features, groups: [...groups] };
}
