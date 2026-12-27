import { act, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { state, queryClient } = vi.hoisted(() => ({
  state: { canSeeRanking: false, perms: [] as string[] },
  queryClient: { cancelQueries: vi.fn(), resetQueries: vi.fn() },
}));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/lib/queryClient', () => ({ queryClient }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({
    user: { id: 'me' },
    // As in the app: one permission, or a list of which 'any' or all are needed.
    hasPerm: (perm: string | string[], mode?: 'any' | 'all') => {
      const has = (key: string) => state.perms.includes(key);
      const wanted = [perm].flat();
      return mode === 'any' ? wanted.some(has) : wanted.every(has);
    },
    hasFeat: () => true,
  }),
}));
vi.mock('@/features/admin/useAdminAttention', () => ({ useAdminAttention: () => ({ payments: 0 }) }));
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

import { AppSidebar } from '@/components/layout/SidebarContent';
import { useNavCategories } from '@/components/layout/navigation';
import { SidebarProvider } from '@/components/ui/sidebar';

const renderNav = () => renderHook(() => useNavCategories()).result;
const renderSidebar = () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  return render(
    <MemoryRouter>
      <SidebarProvider>
        <AppSidebar />
      </SidebarProvider>
    </MemoryRouter>
  );
};
const items = (nav: ReturnType<typeof renderNav>) => nav.current.flatMap((category) => category.children);
const paths = (nav: ReturnType<typeof renderNav>) => items(nav).map((item) => item.path);

describe('useNavCategories', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.perms = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('lists every page once, in the order of the sidebar', () => {
    state.canSeeRanking = true;
    state.perms = ['users.manage'];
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

  test.each([
    'users.manage',
    'games.admin.merge_accounts',
    'playerzone.refresh',
    'bundesliga.admin',
    'drinks.confirm.payments',
    'drinks.history.admin',
    'grants.manage',
    'admin.analytics.view',
    'admin.audit.view',
    'admin.changelog.view',
  ])('the sidebar shows the admin section to someone whose only right is %s', (permission) => {
    state.perms = [permission];
    renderSidebar();
    expect(screen.getByText('Übersicht')).toBeInTheDocument();
  });

  test('the sidebar has no admin section without an admin tool', () => {
    state.perms = ['drinks.select'];
    renderSidebar();
    expect(screen.queryByText('Admin')).toBeNull();
    expect(screen.queryByText('Übersicht')).toBeNull();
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
