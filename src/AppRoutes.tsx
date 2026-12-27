import { useEffect, useMemo } from 'react';
import { Navigate, Outlet, RouteObject, RouterNavigateOptions, RouterProvider, To, useLocation } from 'react-router';
import { useApplication } from './features/auth/ApplicationContext';
import { SplitRoute } from './components/layout/SplitView';
import { ScrollRestorer } from './components/ScrollRestorer';
import { Megaphone, Swords, Trophy, Users } from 'lucide-react';

import { Has } from './hooks/useGrants';
import { RankingGate } from './features/games/rankingAccess';
import { sentryCreateBrowserRouter } from './instrument';
import { UserWithGroups } from './types/supabaseTypes';

import { GrantsProvider } from './features/auth/GrantsContext';
import { checkForAppUpdate } from './features/pwa/checkForUpdate';
import * as Pages from './routes/lazy-components';

export const AppRoutes = () => {
  const { user } = useApplication();

  const router = useMemo(() => withViewTransitions(createRouter(user)), [user]);
  // Every navigation checks for a new app version.
  useEffect(
    () =>
      router.subscribe((state) => {
        if (state.navigation.state === 'idle') checkForAppUpdate();
      }),
    [router]
  );

  return <RouterProvider router={router} />;
};

/** Every navigation (links, navigate(), redirects) cross-fades the page where the browser supports View Transitions. */
const withViewTransitions = (router: ReturnType<typeof createRouter>) => {
  const navigate = router.navigate;
  router.navigate = ((to: To | null, options?: RouterNavigateOptions) =>
    typeof to === 'number' ? navigate(to) : navigate(to, { viewTransition: true, ...options })) as typeof navigate;
  return router;
};

// A navigation while a cross-fade still runs (a redirect like /training → /training/list, a fast second tap) makes
// React Router skip the running one. Skipping rejects that transition's `ready` promise, which React Router never
// handles, so it surfaced as an unhandled AbortError. The page itself navigates fine; only that fade is dropped.
if ('startViewTransition' in document) {
  const startViewTransition = document.startViewTransition.bind(document);
  document.startViewTransition = ((update) => {
    const transition = startViewTransition(update);
    transition.ready.catch(() => undefined);
    return transition;
  }) as typeof document.startViewTransition;
}

const PrivateRoute = () => {
  const { user } = useApplication();
  const location = useLocation();

  if (!user) return <Navigate to="/auth/login" state={{ path: location.pathname + location.search }} />;

  return (
    <GrantsProvider user={user}>
      <Pages.DialogsProvider>
        <Pages.MainLayout>
          <Outlet />
        </Pages.MainLayout>
        <ScrollRestorer />
      </Pages.DialogsProvider>
    </GrantsProvider>
  );
};

const createRouter = (user: UserWithGroups | null) =>
  sentryCreateBrowserRouter([
    {
      path: '/auth',
      element: <Pages.AuthLayout />,
      children: [
        {
          path: 'login',
          element: <Pages.LoginForm />,
          errorElement: <Pages.ErrorRouteElement />,
        },
        {
          path: 'signup',
          element: <Pages.SignUpForm />,
          errorElement: <Pages.ErrorRouteElement />,
        },
        {
          path: 'forgot-password',
          element: <Pages.ForgotPassword />,
          errorElement: <Pages.ErrorRouteElement />,
        },
        {
          path: 'reset-password',
          element: <Pages.ResetPassword />,
          errorElement: <Pages.ErrorRouteElement />,
        },
      ],
    },
    {
      // A trial invite link: works signed out (start as a guest) and signed in.
      path: '/probe/:token',
      element: <Pages.TrialInvitePage />,
      errorElement: <Pages.ErrorRouteElement />,
    },
    {
      path: '/',
      element: <PrivateRoute />,
      errorElement: <Pages.ErrorRouteElement />,
      children: [
        {
          path: '',
          errorElement: <Pages.ErrorRouteElement />,
          children: [
            {
              index: true,
              element: (
                <>
                  {(user?.groups.length ?? 0) > 0 ? (
                    <Navigate to={import.meta.env.VITE_APP_HOMEPAGE ?? '/home'} />
                  ) : (
                    <Navigate to={'/help'} />
                  )}
                </>
              ),
            },
            {
              path: '/help',
              element: <Pages.AppInformation />,
            },
            {
              path: '/home',
              element: <Pages.HomePage />,
            },
            {
              path: '/keys',
              element: <Pages.ItemHolderScreen />,
            },
            {
              path: '/notifications',
              element: <Pages.NotificationScreen />,
            },
            {
              path: '/costs',
              element: (
                <Has feat={'costs'} fallback={<Pages.FeatureLockedRouteElement />}>
                  <Pages.TournamentCostsPage />
                </Has>
              ),
            },
            {
              path: '/bundesliga',
              element: (
                <Has feat={'bundesliga'} fallback={<Pages.FeatureLockedRouteElement />}>
                  <Outlet />
                </Has>
              ),
              children: [
                { index: true, element: <Pages.BundesligaTeamPage /> },
                { path: 'planner', element: <Pages.BundesligaPlannerPage /> },
              ],
            },
            {
              path: '/coaching',
              element: (
                <Has feat={'coaching'} perm={'event.signup.trainer'} fallback={<Pages.FeatureLockedRouteElement />}>
                  <Pages.CoachingSplitView />
                </Has>
              ),
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                { index: true, element: <Pages.CoachingPage /> },
                { path: 'event/:selectedEventId', element: <Pages.EventInformation /> },
              ],
            },
            {
              path: '/shop',
              element: (
                <Has feat={'shop'} fallback={<Pages.FeatureLockedRouteElement />}>
                  <Outlet />
                </Has>
              ),
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                { index: true, element: <Pages.ShopPage /> },
                { path: 'items/:itemId', element: <Pages.ShopItemPage /> },
                { path: 'orders', element: <Pages.ShopOrdersPage /> },
                { path: 'orders/:orderId', element: <Pages.ShopOrderPage /> },
                { path: 'rounds/:roundId', element: <Pages.ShopRoundPage /> },
                { path: 'manage', element: <Pages.ShopManagePage /> },
                { path: 'manage/rounds/:roundId', element: <Pages.ShopRoundManagePage /> },
              ],
            },
            {
              path: '/constellations',
              element: (
                <Has perm={'constellations.use'} fallback={<Pages.UnauthorizedRouteElement />}>
                  <Pages.ConstellationsPage />
                </Has>
              ),
            },
            {
              path: '/user',
              element: <Outlet />,
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                {
                  index: true,
                  element: <Pages.User />,
                },
                {
                  path: ':section',
                  element: <Pages.User />,
                },
              ],
            },
            {
              path: '/drinks',
              element: (
                <Has feat={'drinks'} fallback={<Pages.FeatureLockedRouteElement />}>
                  <Outlet />
                </Has>
              ),
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                {
                  index: true,
                  element: <Navigate to="/drinks/list" />,
                },
                {
                  path: 'list',
                  element: <Pages.DrinkListScreen />,
                },
                {
                  path: 'history',
                  element: <Pages.HistoryScreenProvider />,
                },
                {
                  path: 'payments',
                  element: <Pages.PayDrinksScreen />,
                },
              ],
            },
            {
              path: '/challenges',
              element: (
                <Has feat={'challenges'} fallback={<Pages.FeatureLockedRouteElement />}>
                  <Outlet />
                </Has>
              ),
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                {
                  index: true,
                  element: <Navigate to="/challenges/list" />,
                },
                {
                  element: (
                    <SplitRoute
                      param="challengeId"
                      list={(id) => <Pages.ChallengeList selectedId={id} />}
                      emptyIcon={<Trophy />}
                      emptyTitle="challenge.list.noneSelected"
                      emptyDescription="challenge.list.noneSelectedDescription"
                    />
                  ),
                  children: [
                    {
                      path: 'list',
                      element: <Pages.ChallengeList />,
                    },
                    {
                      path: ':challengeId',
                      element: <Pages.ChallengeInfoScreen />,
                    },
                  ],
                },
              ],
            },
            {
              path: '/announcements',
              element: (
                <Has feat={'announcements'} fallback={<Pages.FeatureLockedRouteElement />}>
                  <Outlet />
                </Has>
              ),
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                {
                  index: true,
                  element: <Navigate to="/announcements/list" />,
                },
                {
                  element: (
                    <SplitRoute
                      param="announcementId"
                      list={(id) => <Pages.AnnouncementList selectedId={id} />}
                      emptyIcon={<Megaphone />}
                      emptyTitle="announcements.noneSelected"
                      emptyDescription="announcements.noneSelectedDescription"
                    />
                  ),
                  children: [
                    {
                      path: 'list',
                      element: <Pages.AnnouncementList />,
                    },
                    {
                      path: ':announcementId',
                      element: <Pages.AnnouncementPage />,
                    },
                  ],
                },
              ],
            },
            {
              path: '/groups',
              element: <Outlet />,
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                {
                  index: true,
                  element: <Navigate to="/groups/list" />,
                },
                {
                  element: (
                    <SplitRoute
                      param="groupId"
                      list={(id) => <Pages.PublicGroupList selectedId={id} />}
                      emptyIcon={<Users />}
                      emptyTitle="groups.noneSelected"
                      emptyDescription="groups.noneSelectedDescription"
                    />
                  ),
                  children: [
                    {
                      path: 'list',
                      element: <Pages.PublicGroupList />,
                    },
                    {
                      path: ':groupId',
                      element: <Pages.PublicGroupInformation />,
                    },
                    {
                      path: ':groupId/members',
                      // Own key: both routes render the same component, and without it React would keep the overview's state.
                      element: <Pages.PublicGroupInformation key="members" screen="members" />,
                    },
                  ],
                },
              ],
            },
            {
              path: '/training',
              element: (
                <Has feat={'events'} fallback={<Pages.TrainingLocked />}>
                  <Outlet />
                </Has>
              ),
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                {
                  index: true,
                  element: <Navigate to="/training/list" />,
                },
                {
                  path: 'recurringEvents',
                  element: <Pages.RecurringEvents />,
                },
                {
                  element: <Pages.EventsSplitView />,
                  children: [
                    {
                      path: 'list',
                      element: <Pages.EventScreen />,
                    },
                    {
                      path: 'event/:selectedEventId',
                      element: <Pages.EventInformation />,
                    },
                  ],
                },
              ],
            },
            {
              path: '/matches',
              element: (
                <Has feat={'games'} fallback={<Pages.FeatureLockedRouteElement />}>
                  <Outlet />
                </Has>
              ),
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                {
                  index: true,
                  element: <Navigate to="/matches/list" />,
                },
                {
                  element: (
                    <SplitRoute
                      param="matchId"
                      list={(id) => <Pages.GameList selectedId={id} />}
                      emptyIcon={<Swords />}
                      emptyTitle="games.list.noneSelected"
                      emptyDescription="games.list.noneSelectedDescription"
                    />
                  ),
                  children: [
                    {
                      path: 'list',
                      element: <Pages.GameList />,
                    },
                    {
                      path: ':matchId',
                      element: <Pages.MatchInformation />,
                    },
                  ],
                },
                {
                  path: 'leaderboard',
                  element: (
                    <RankingGate fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.Leaderboard />
                    </RankingGate>
                  ),
                },
              ],
            },
            {
              path: '/admin',
              element: <Outlet />,
              errorElement: <Pages.ErrorRouteElement />,
              children: [
                {
                  index: true,
                  element: <Pages.AdminDashboard />,
                },
                {
                  path: 'drinks/history',
                  element: (
                    <Has perm={'drinks.history.admin'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.AdminHistoryScreen />
                    </Has>
                  ),
                },
                {
                  path: 'drinks/payments',
                  element: (
                    <Has perm={'drinks.confirm.payments'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.PaymentsPendingAdmin />
                    </Has>
                  ),
                },
                {
                  path: 'users',
                  element: (
                    <Has perm={'users.manage'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.AdminUserList />
                    </Has>
                  ),
                },
                {
                  path: 'analytics',
                  element: (
                    <Has perm={'admin.analytics.view'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.AdminAnalytics />
                    </Has>
                  ),
                },
                {
                  path: 'analytics/:report',
                  element: (
                    <Has perm={'admin.analytics.view'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.AdminAnalytics />
                    </Has>
                  ),
                },
                {
                  path: 'grants',
                  element: (
                    <Has perm={'grants.manage'}>
                      <Pages.GrantsManager />
                    </Has>
                  ),
                },
                {
                  path: 'merge_accounts',
                  element: (
                    <Has perm={'games.admin.merge_accounts'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.UserPlayerMapping />
                    </Has>
                  ),
                },
                {
                  path: 'bundesliga',
                  element: (
                    <Has perm={'bundesliga.admin'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.BundesligaAdminScreen />
                    </Has>
                  ),
                },
                {
                  path: 'playerzone',
                  element: (
                    <Has perm={'playerzone.refresh'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.PlayerzoneRefreshScreen />
                    </Has>
                  ),
                },
                {
                  path: 'audit_log',
                  element: (
                    <Has perm={'admin.audit.view'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.AuditLogScreen />
                    </Has>
                  ),
                },
                {
                  path: 'changelog',
                  element: (
                    <Has perm={'admin.changelog.view'} fallback={<Pages.UnauthorizedRouteElement />}>
                      <Pages.ChangelogScreen />
                    </Has>
                  ),
                },
              ],
            },
            {
              path: '*',
              element: <Navigate to="/" replace />,
            },
          ],
        },
      ],
    },
  ] as RouteObject[]);
