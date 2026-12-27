import { lazyWithRetry } from '@/hooks/lazyWithRetry';

export const HistoryScreenProvider = lazyWithRetry(() => import('@/features/drinks/HistoryScreen.page'));
export const PayDrinksScreen = lazyWithRetry(() => import('@/features/drinks/PayDrinksScreen'));
export const DrinkListScreen = lazyWithRetry(() => import('@/features/drinks/DrinkListScreen'));
export const EventInformation = lazyWithRetry(() => import('@/features/events/EventInformation.page'));
export const EventScreen = lazyWithRetry(() => import('@/features/events/EventList'));
export const EventsSplitView = lazyWithRetry(() => import('@/features/events/EventsSplitView'));
export const NotificationScreen = lazyWithRetry(() => import('@/features/notifications/NotificationScreen'));
export const ChallengeInfoScreen = lazyWithRetry(() => import('@/features/challenges/ChallengeInformation.provider'));
export const PublicGroupList = lazyWithRetry(() => import('@/features/groups/PublicGroupList'));
export const PublicGroupInformation = lazyWithRetry(() => import('@/features/groups/PublicGroupInformation'));
export const AppInformation = lazyWithRetry(() => import('@/components/AppInformation'));
export const ErrorRouteElement = lazyWithRetry(() => import('@/components/ErrorRouteElement'));
export const MainLayout = lazyWithRetry(() => import('@/components/layout/MainLayout'));
export const DialogsProvider = lazyWithRetry(() => import('@/contexts/DialogsProvider'));
export const AdminAnalytics = lazyWithRetry(() => import('@/features/admin/AdminAnalytics'));
export const AdminDashboard = lazyWithRetry(() => import('@/features/admin/AdminDashboard'));
export const AdminUserList = lazyWithRetry(() => import('@/features/admin/AdminUserList'));
export const PlayerzoneRefreshScreen = lazyWithRetry(() => import('@/features/admin/PlayerzoneRefreshScreen'));
export const AuthLayout = lazyWithRetry(() => import('@/features/auth/AuthLayout'));
export const ForgotPassword = lazyWithRetry(() => import('@/features/auth/ForgotPassword'));
export const ResetPassword = lazyWithRetry(() => import('@/features/auth/ResetPassword'));
export const LoginForm = lazyWithRetry(() => import('@/features/auth/LoginForm'));
export const TrialInvitePage = lazyWithRetry(() => import('@/features/trials/TrialInvitePage'));
export const SignUpForm = lazyWithRetry(() => import('@/features/auth/SignUpForm'));
export const ChallengeList = lazyWithRetry(() => import('@/features/challenges/ChallengeList'));
export const AnnouncementList = lazyWithRetry(() => import('@/features/announcements/AnnouncementList'));
export const AnnouncementPage = lazyWithRetry(() => import('@/features/announcements/AnnouncementPage'));
export const GameList = lazyWithRetry(() => import('@/features/games/GameList'));
export const Leaderboard = lazyWithRetry(() => import('@/features/games/Leaderboard'));
export const CoachingSplitView = lazyWithRetry(() => import('@/features/coaching/CoachingSplitView'));
export const CoachingPage = lazyWithRetry(() => import('@/features/coaching/CoachingPage'));
export const ShopPage = lazyWithRetry(() => import('@/features/shop/ShopPage'));
export const ShopItemPage = lazyWithRetry(() => import('@/features/shop/ShopItemPage'));
export const ShopOrdersPage = lazyWithRetry(() => import('@/features/shop/ShopOrdersPage'));
export const ShopOrderPage = lazyWithRetry(() => import('@/features/shop/ShopOrderPage'));
export const ShopManagePage = lazyWithRetry(() => import('@/features/shop/ShopManagePage'));
export const ShopRoundPage = lazyWithRetry(() => import('@/features/shop/ShopRoundPage'));
export const ShopRoundManagePage = lazyWithRetry(() => import('@/features/shop/ShopRoundManagePage'));
export const ConstellationsPage = lazyWithRetry(() => import('@/features/constellations/ConstellationsPage'));
export const MatchInformation = lazyWithRetry(() => import('@/features/games/MatchInformation'));
export const HomePage = lazyWithRetry(() => import('@/features/homepage/HomePage'));
export const ItemHolderScreen = lazyWithRetry(() => import('@/features/keys/ItemHolderScreen'));
export const GrantsManager = lazyWithRetry(() => import('@/features/grants/GrantsManager'));
export const AdminHistoryScreen = lazyWithRetry(() => import('@/features/admin/AdminHistoryScreen'));
export const PaymentsPendingAdmin = lazyWithRetry(() => import('@/features/admin/PaymentsPendingAdmin'));
export const UserPlayerMapping = lazyWithRetry(() => import('@/features/admin/UserPlayerMapping'));
export const ChangelogScreen = lazyWithRetry(() => import('@/features/admin/ChangelogScreen'));
export const AuditLogScreen = lazyWithRetry(() => import('@/features/admin/AuditLogScreen'));
export const RecurringEvents = lazyWithRetry(() => import('@/features/events/RecurringEvents'));
export const User = lazyWithRetry(() => import('@/features/profile/User'));
export const FeatureLockedRouteElement = lazyWithRetry(() => import('@/components/FeatureLockedRouteElement'));
export const TrainingLocked = lazyWithRetry(() => import('@/features/events/TrainingLocked'));
export const UnauthorizedRouteElement = lazyWithRetry(() => import('@/components/UnauthorizedRouteElement'));
export const TournamentCostsPage = lazyWithRetry(() => import('@/features/costs/TournamentCostsPage'));
export const BundesligaPlannerPage = lazyWithRetry(() => import('@/features/bundesliga/BundesligaPlannerPage'));
export const BundesligaTeamPage = lazyWithRetry(() => import('@/features/bundesliga/BundesligaTeamPage'));
export const BundesligaAdminScreen = lazyWithRetry(() => import('@/features/admin/BundesligaAdminScreen'));

/** Downloads the code of the first signed-in screen while the user and grants still load (errors surface on render). */
export const preloadStartupPages = () => {
  Promise.all([
    import('@/components/layout/MainLayout'),
    import('@/contexts/DialogsProvider'),
    import('@/features/homepage/HomePage'),
  ]).catch(() => undefined);
};
