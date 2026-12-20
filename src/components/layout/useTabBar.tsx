import { useGrants } from '@/features/auth/GrantsContext';
import { CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavItem, NavPermission, useNavCategories } from './navigation';
import { resolveTabs, TAB_KEYS, TabKey, TabSlot } from './tabBarChoice';

const TAB_PATHS: Record<TabKey, string> = {
  events: 'training/list',
  notifications: 'notifications',
  account: 'user',
  announcements: 'announcements/list',
  drinks: 'drinks/list',
  drinksHistory: 'drinks/history',
  drinksPayments: 'drinks/payments',
  costs: 'costs',
  groups: 'groups/list',
  matches: 'matches/list',
  leaderboard: 'matches/leaderboard',
  constellations: 'constellations',
  coaching: 'coaching',
  shop: 'shop',
  challenges: 'challenges/list',
  bundesliga: 'bundesliga',
  items: 'keys',
};

// The default tabs keep the names the bar has always used, also as their title in the settings.
const TAB_NAMES: Partial<Record<TabKey, string>> = {
  events: 'navigation.tabs.events',
  notifications: 'navigation.tabs.notifications',
  account: 'navigation.tabs.account',
};

// Shorter labels for long page titles, so they fit a 72 px tab.
const SHORT_LABELS: Partial<Record<TabKey, string>> = {
  announcements: 'navigation.tabs.announcements',
  costs: 'navigation.tabs.costs',
  constellations: 'navigation.tabs.constellations',
  coaching: 'navigation.tabs.coaching',
};

export type TabPage = NavItem & { key: TabKey; path: string; label: string };

/** The pages that can sit in the tab bar, taken from the navigation list (title, icon, badge, rights). */
export function useTabPages(): Map<TabKey, TabPage> {
  const { t } = useTranslation();
  const { hasPerm, hasFeat } = useGrants();
  const categories = useNavCategories();

  const allowed = (permission?: NavPermission) => {
    if (!permission) return true;
    const mode = permission.any ? 'any' : 'all';
    return (!permission.perm || hasPerm(permission.perm, mode)) && (!permission.feat || hasFeat(permission.feat, mode));
  };

  const pages = new Map<TabKey, TabPage>();
  for (const key of TAB_KEYS) {
    for (const category of categories) {
      const item = category.children.find((child) => child.path === TAB_PATHS[key]);
      if (!item || !allowed(category.permission) || !allowed(item.permission)) continue;
      const name = TAB_NAMES[key];
      const title = name ? t(name) : item.title;
      const label = SHORT_LABELS[key];
      pages.set(key, {
        ...item,
        key,
        path: TAB_PATHS[key],
        title,
        label: label ? t(label) : title,
        // The tab bar has always shown a calendar for events; the sidebar keeps its volleyball.
        icon: key === 'events' ? <CalendarDays /> : item.icon,
      });
      break;
    }
  }
  return pages;
}

/** The three middle tabs the user picked, with pages they can no longer open replaced by defaults. */
export function useTabBar() {
  const { user } = useGrants();
  const pages = useTabPages();
  const slots: TabSlot[] = resolveTabs(user.tab_bar, (key) => pages.has(key));
  return { slots, pages, saved: user.tab_bar };
}
