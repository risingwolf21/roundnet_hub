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
  useLiveInvalidate(
    'grants',
    [
      { table: 'user_direct_grants', filter: `user=eq.${userId}` },
      { table: 'group_user_mapping', filter: `user=eq.${userId}` },
      { table: 'group_permissions' },
      { table: 'group_features' },
    ],
    [authKeys.currentUserGrants(userId)],
    !!userId
  );

  const toArray = (v?: Permission | Permission[] | Feature | Feature[]) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  const ensureArray = (list: any): string[] => Array.isArray(list) ? list : [];

  const check = (need: string[], list: any, mode: Mode) => {
    const safeList = ensureArray(list);

    if (need.length === 0) return true;

    return mode === 'any'
      ? need.some((k) => safeList.includes(k))
      : need.every((k) => safeList.includes(k));
  };

  const has = useMemo(() => {
    const hasPerm = (k: Permission | Permission[], mode: Mode = 'all') => check(toArray(k), q.data?.perm ?? empty.perm, mode);
    const hasFeat = (k: Feature | Feature[], mode: Mode = 'all') => check(toArray(k), q.data?.feat ?? empty.feat, mode);
    return { hasPerm, hasFeat };
  }, [q.data]);

  return {
    isEmpty: (q.data?.perm.length === 0) && (q.data?.feat.length === 0),
    refetchUserGrants: q.refetch,
    loading: q.isLoading,
    grants: q.data ?? empty,
    ...has,
  };
}
