import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { state, queryClient } = vi.hoisted(() => ({
  state: { canSeeRanking: false },
  queryClient: { cancelQueries: vi.fn(), resetQueries: vi.fn() },
}));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/lib/queryClient', () => ({ queryClient }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/features/games/rankingAccess', () => ({ useCanSeeRanking: () => state.canSeeRanking }));
vi.mock('@/tanstack/announcements', () => ({ useNewAnnouncements: () => [{}, {}] }));
vi.mock('@/tanstack/notifications', () => ({ useUnreadNotificationCount: () => ({ data: 5 }) }));
vi.mock('@/tanstack/groups', () => ({
  useGroups: () => ({
    data: [
      { id: 'mine', user_group_role: 'admin' },
      { id: 'other', user_group_role: 'user' },
    ],
  }),
  useRequestedUsersPerGroup: () => ({ data: [{ group: 'mine' }, { group: 'other' }] }),
}));

import { useNavCategories } from '@/components/layout/navigation';

const renderNav = () => renderHook(() => useNavCategories()).result;
const items = (nav: ReturnType<typeof renderNav>) => nav.current.flatMap((category) => category.children);
const paths = (nav: ReturnType<typeof renderNav>) => items(nav).map((item) => item.path);

describe('useNavCategories', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('lists every page once, in the order of the sidebar', () => {
    state.canSeeRanking = true;
    expect(paths(renderNav())).toEqual([
      'home',
      'user',
      'drinks/list',
      'drinks/history',
      'drinks/payments',
      'costs',
      'announcements/list',
      'training/list',
      'groups/list',
      'matches/list',
      'matches/leaderboard',
      'constellations',
      'coaching',
      'shop',
      'challenges/list',
      'bundesliga',
      'keys',
      'notifications',
      'admin',
      'help',
      undefined,
      undefined,
    ]);
  });

  test('the leaderboard only shows for people who may see the ranking', () => {
    state.canSeeRanking = false;
    expect(paths(renderNav())).not.toContain('matches/leaderboard');
  });

  test('counts news, and only join requests of groups the user runs', () => {
    const badges = Object.fromEntries(items(renderNav()).map((item) => [item.path, item.badge]));
    expect(badges).toMatchObject({ 'announcements/list': 2, 'groups/list': 1, notifications: 5 });
  });

  test('refresh empties the cached data and reloads, even if the update check hangs', async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const update = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { getRegistration: async () => ({ update }) } });

    const nav = renderNav();
    const refresh = () =>
      act(() => {
        items(nav).find((item) => item.onClick)!.onClick!();
      });
    refresh();
    refresh();
    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(update).toHaveBeenCalledTimes(1);
    expect(queryClient.resetQueries).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
