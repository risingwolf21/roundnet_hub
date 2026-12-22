// src/features/grants/useUserGrantsQuery.ts
import { Feature, Permission } from '@/generated/supabase-types';
import { useLiveInvalidate } from '@/lib/useLiveInvalidate';
import { authKeys, useCurrentUserGrants } from '@/tanstack/auth';
import { useMemo } from 'react';

export type GrantsState = { perm: string[]; feat: string[] };
export type Mode = 'all' | 'any';

const empty: GrantsState = { perm: [], feat: [] };

export function useUserGrantsQuery(userId: string | undefined | null) {
  const q = useCurrentUserGrants(userId);

  // Live and as accurate as possible: a permission change shows up (or locks a page) right away.
  // Triggers bump the user's row in user_grants_changed on any change to their direct grants, memberships or
  // their groups' permissions/features (see migration 20261219120000_grants_live_signal).
  useLiveInvalidate(
    'grants',
    [{ table: 'user_grants_changed', filter: `user=eq.${userId}` }],
    [authKeys.currentUserGrants(userId)],
    !!userId
  );

  const toArray = (need?: Permission | Permission[] | Feature | Feature[]) => {
    if (need == null) return [];
    return Array.isArray(need) ? need : [need];
  };
  const ensureArray = (list: any): string[] => (Array.isArray(list) ? list : []);

  const check = (need: string[], list: any, mode: Mode) => {
    const safeList = ensureArray(list);

    if (need.length === 0) return true;

    return mode === 'any'
      ? need.some((right) => safeList.includes(right))
      : need.every((right) => safeList.includes(right));
  };

  const has = useMemo(() => {
    const hasPerm = (need: Permission | Permission[], mode: Mode = 'all') =>
      check(toArray(need), q.data?.perm ?? empty.perm, mode);
    const hasFeat = (need: Feature | Feature[], mode: Mode = 'all') =>
      check(toArray(need), q.data?.feat ?? empty.feat, mode);
    return { hasPerm, hasFeat };
  }, [q.data]);

  return {
    isEmpty: q.data?.perm.length === 0 && q.data?.feat.length === 0,
    refetchUserGrants: q.refetch,
    loading: q.isLoading,
    grants: q.data ?? empty,
    ...has,
  };
}
