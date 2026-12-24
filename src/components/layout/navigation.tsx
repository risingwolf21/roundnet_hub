import { useGrants } from '@/features/auth/GrantsContext';
import { Feature, Permission } from '@/generated/supabase-types';
import { Has } from '@/hooks/useGrants';
import { useCanSeeRanking } from '@/features/games/rankingAccess';
import { useGroups, useRequestedUsersPerGroup } from '@/tanstack/groups';
import { useNewAnnouncements } from '@/tanstack/announcements';
import { useUnreadNotificationCount } from '@/tanstack/notifications';
import {
  Bell,
  ClipboardCheck,
  ClipboardList,
  Euro,
  HelpCircle,
  History,
  Home,
  LayoutDashboard,
  Medal,
  Megaphone,
  Package,
  Receipt,
  RefreshCcw,
  Shuffle,
  ShoppingBag,
  Swords,
  Trophy,
  User,
  Users,
  Volleyball,
  Wine,
} from 'lucide-react';
import type { TFunction } from 'i18next';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '../ui/spinner';
import { useAppUpdate } from './useAppUpdate';

export type NavPermission = {
  any?: boolean;
  perm?: Permission | Permission[];
  feat?: Feature | Feature[];
};

export type NavItem = {
  title: string;
  icon: React.ReactNode;
  /** A count shown next to the item (open requests, unread notifications). */
  badge?: number;
  path?: string;
  onClick?: () => void;
  permission?: NavPermission;
};

export type NavCategory = {
  key: string;
  header?: string;
  permission?: NavPermission;
  children: NavItem[];
};

/** Renders children only when the grants allow it; no permission means always. */
export const NavGate = ({ permission, children }: { permission?: NavPermission; children: React.ReactNode }) =>
  permission ? (
    <Has feat={permission.feat} perm={permission.perm} any={permission.any} fallback={<></>}>
      {children}
    </Has>
  ) : (
    <>{children}</>
  );

export const formatBadge = (count: number) => (count > 99 ? '99+' : String(count));

/** Join requests the user can accept: members may read them too, but only group admins act on them. */
export function useOpenJoinRequests() {
  const { user } = useGrants();
  const { data: requested_group_joins = [] } = useRequestedUsersPerGroup(user);
  const { data: groups = [] } = useGroups();
  const adminGroups = new Set(groups.filter((group) => group.user_group_role === 'admin').map((group) => group.id));
  return requested_group_joins.filter((request) => adminGroups.has(request.group)).length;
}

export function useUnreadNotifications() {
  const { user } = useGrants();
  const { data: unread = 0 } = useUnreadNotificationCount(user);
  return unread;
}

/** Every place the app can navigate to, grouped as in the sidebar. The phone's "Mehr" panel shows the same list. */
export function useNavCategories(): NavCategory[] {
  const { t } = useTranslation();
  const canSeeRanking = useCanSeeRanking();
  const badges = {
    newAnnouncements: useNewAnnouncements().length,
    openJoinRequests: useOpenJoinRequests(),
    unreadNotifications: useUnreadNotifications(),
  };
  const appUpdate = useAppUpdate();

  return [
    homeCategory(t),
    drinksCategory(t),
    mainCategory(t, badges, canSeeRanking),
    adminCategory(t),
    infoCategory(t, appUpdate),
  ];
}

const homeCategory = (t: TFunction): NavCategory => ({
  key: 'headerList',
  children: [
    {
      title: t('navigation.home'),
      icon: <Home />,
      // No gate: the home page adapts to the user's grants, and without it accounts with few
      // features (e.g. trial guests) have no way back once they leave it.
      path: 'home',
    },
    {
      title: t('navigation.account'),
      icon: <User />,
      path: 'user',
    },
  ],
});

const drinksCategory = (t: TFunction): NavCategory => ({
  header: t('navigation.drinks'),
  key: 'drinksList',
  permission: {
    feat: 'drinks',
  },
  children: [
    {
      title: t('navigation.drinks'),
      icon: <Wine className="h-5 w-5" />,
      path: 'drinks/list',
      permission: {
        perm: 'drinks.select',
      },
    },
    {
      title: t('browse.history'),
      icon: <History />,
      path: 'drinks/history',
      permission: {
        perm: 'drinks.view.own-history',
      },
    },
    {
      title: t('browse.payment'),
      icon: <Euro />,
      path: 'drinks/payments',
      permission: {
        perm: 'drinks.view.own-payments',
      },
    },
  ],
});

type Badges = { newAnnouncements: number; openJoinRequests: number; unreadNotifications: number };

const mainCategory = (t: TFunction, badges: Badges, canSeeRanking: boolean): NavCategory => ({
  key: 'mainList',
  children: [
    {
      title: t('navigation.costs'),
      icon: <Receipt />,
      path: 'costs',
      permission: { feat: 'costs' },
    },
    {
      title: t('navigation.announcements'),
      icon: <Megaphone />,
      path: 'announcements/list',
      badge: badges.newAnnouncements,
      permission: {
        feat: 'announcements',
      },
    },
    {
      title: t('navigation.training'),
      icon: <Volleyball />,
      path: 'training/list',
      permission: {
        feat: 'events',
      },
    },
    {
      title: t('navigation.groups'),
      icon: <Users />,
      path: 'groups/list',
      badge: badges.openJoinRequests,
    },
    {
      title: t('navigation.matches'),
      icon: <Trophy />,
      path: 'matches/list',
      permission: {
        feat: 'games',
      },
    },
    ...(canSeeRanking
      ? [
          {
            title: t('navigation.leaderboard'),
            icon: <Medal />,
            path: 'matches/leaderboard',
            permission: {
              feat: 'games',
            },
          } satisfies NavItem,
        ]
      : []),
    {
      title: t('navigation.constellations'),
      icon: <Shuffle />,
      path: 'constellations',
      permission: {
        perm: 'constellations.use',
      },
    },
    {
      title: t('navigation.coaching'),
      icon: <ClipboardCheck />,
      path: 'coaching',
      permission: {
        feat: 'coaching',
        perm: 'event.signup.trainer',
      },
    },
    {
      title: t('navigation.shop'),
      icon: <ShoppingBag />,
      path: 'shop',
      permission: {
        feat: 'shop',
      },
    },
    {
      title: t('navigation.challenges'),
      icon: <Swords />,
      path: 'challenges/list',
      permission: {
        feat: 'challenges',
      },
    },
    {
      title: t('navigation.bundesliga'),
      icon: <ClipboardList />,
      path: 'bundesliga',
      permission: {
        feat: 'bundesliga',
      },
    },
    {
      title: t('browse.keys'),
      icon: <Package />,
      path: 'keys',
      permission: {
        feat: 'items',
      },
    },
    {
      title: t('browse.notifications'),
      icon: <Bell />,
      path: 'notifications',
      badge: badges.unreadNotifications,
    },
  ],
});

/** Any of these opens the admin area. */
const ADMIN_PERMISSIONS: Permission[] = [
  'drinks.confirm.payments',
  'drinks.manage',
  'users.manage',
  'drinks.history.admin',
  'grants.manage',
  'supabase.admin',
  'admin.analytics.view',
];

const adminCategory = (t: TFunction): NavCategory => ({
  key: 'adminList',
  header: t('navigation.adminHeader'),
  permission: {
    perm: ADMIN_PERMISSIONS,
    any: true,
  },
  children: [
    {
      title: t('browse.adminOverview'),
      icon: <LayoutDashboard />,
      path: 'admin',
      permission: {
        perm: [...ADMIN_PERMISSIONS, 'games.admin.merge_accounts'],
        any: true,
      },
    },
  ],
});

const infoCategory = (t: TFunction, appUpdate: ReturnType<typeof useAppUpdate>): NavCategory => ({
  key: 'infoList',
  children: [
    {
      title: t('navigation.help'),
      path: 'help',
      icon: <HelpCircle />,
    },
    {
      title: t('navigation.refresh'),
      onClick: appUpdate.start,
      icon: appUpdate.isUpdating ? <Spinner /> : <RefreshCcw />,
    },
    {
      title: appVersion(),
      icon: <Package />,
    },
  ],
});

export const appVersion = () => import.meta.env.VITE_APP_VERSION;
