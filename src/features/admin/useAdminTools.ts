import { Permission } from '@/generated/supabase-types';
import {
  ChartArea,
  Euro,
  GitMerge,
  History,
  KeyRound,
  Newspaper,
  RefreshCw,
  ScrollText,
  Trophy,
  Users,
} from 'lucide-react';
import { ElementType } from 'react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';
import { useAdminAttention } from './useAdminAttention';

export type AdminTool = {
  title: string;
  description: string;
  icon: ElementType;
  path: string;
  perm: Permission;
  badge?: number;
};

/** The admin tools the user may use, grouped by topic. The admin overview and the phone's "Mehr" panel show them. */
export const useAdminTools = () => {
  const { t } = useTranslation();
  const { hasPerm } = useGrants();
  const attention = useAdminAttention();

  const groups: { key: string; title: string; items: AdminTool[] }[] = [
    {
      key: 'community',
      title: t('admin.dashboard.groups.community'),
      items: [
        {
          title: t('browse.manageUsers'),
          description: t('admin.dashboard.tools.users'),
          icon: Users,
          path: '/admin/users',
          perm: 'users.manage',
        },
        {
          title: t('browse.merge_accounts'),
          description: t('admin.dashboard.tools.mergeAccounts'),
          icon: GitMerge,
          path: '/admin/merge_accounts',
          perm: 'games.admin.merge_accounts',
        },
        {
          title: t('browse.playerzone'),
          description: t('admin.dashboard.tools.playerzone'),
          icon: RefreshCw,
          path: '/admin/playerzone',
          perm: 'playerzone.refresh',
        },
        {
          title: t('browse.bundesliga'),
          description: t('admin.dashboard.tools.bundesliga'),
          icon: Trophy,
          path: '/admin/bundesliga',
          perm: 'bundesliga.admin',
        },
      ],
    },
    {
      key: 'drinks',
      title: t('admin.dashboard.groups.drinks'),
      items: [
        {
          title: t('browse.managePayments'),
          description: t('admin.dashboard.tools.payments'),
          icon: Euro,
          path: '/admin/drinks/payments',
          perm: 'drinks.confirm.payments',
          badge: attention.payments,
        },
        {
          title: t('browse.completeHistory'),
          description: t('admin.dashboard.tools.history'),
          icon: History,
          path: '/admin/drinks/history',
          perm: 'drinks.history.admin',
        },
      ],
    },
    {
      key: 'access',
      title: t('admin.dashboard.groups.access'),
      items: [
        {
          title: t('browse.permissions'),
          description: t('admin.dashboard.tools.permissions'),
          icon: KeyRound,
          path: '/admin/grants',
          perm: 'grants.manage',
        },
        {
          title: t('browse.analytics'),
          description: t('admin.dashboard.tools.analytics'),
          icon: ChartArea,
          path: '/admin/analytics',
          perm: 'admin.analytics.view',
        },
        {
          title: t('browse.auditLog'),
          description: t('admin.dashboard.tools.auditLog'),
          icon: ScrollText,
          path: '/admin/audit_log',
          perm: 'admin.audit.view',
        },
        {
          title: t('browse.changelog'),
          description: t('admin.dashboard.tools.changelog'),
          icon: Newspaper,
          path: '/admin/changelog',
          perm: 'admin.changelog.view',
        },
      ],
    },
  ];

  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => hasPerm(item.perm)) }))
    .filter((group) => group.items.length > 0);
};
