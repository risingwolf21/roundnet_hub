import { SplitView } from '@/components/layout/SplitView';
import { AppBar } from '@/components/ui/appbar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/components/ui/theme-provider';
import { AVAILABLE_FEATURES } from '@/contexts/FeatureToggleContext';
import { isPushActiveOnThisDevice } from '@/features/push/pushSubscription';
import { Feature } from '@/generated/supabase-types';
import { useIsWide } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { usePlayer } from '@/tanstack/player_data';
import { getInitials } from '@/utils';
import {
  Bell,
  CalendarIcon,
  ChartColumn,
  ChevronRight,
  FingerprintPattern,
  FlaskConical,
  LogOut,
  PanelBottom,
  RectangleEllipsis,
  SunMoon,
  User as UserIcon,
  Volleyball,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { AccountTab } from './tabs/AccountTab';
import { CalendarTab } from './tabs/CalendarTab';
import { ChangePasswordTab } from './tabs/ChangePasswordTab';
import { NotificationsTab } from './tabs/NotificationsTab';
import { PasskeysTab } from './tabs/PasskeysTab';
import { PlayerzoneTab } from './tabs/PlayerzoneTab';
import { StatsTab } from './tabs/StatsTab';
import { AppearanceTab } from './tabs/AppearanceTab';
import { TabBarTab } from './tabs/TabBarTab';
import { TestLabTab } from './tabs/TestLabTab';
import { useTabBar } from '@/components/layout/useTabBar';
import { visibleColor } from '@/features/groups/groupColor';

export type SectionItem = {
  title: string;
  /** Second line of the overview row; Playerzone shows the RG ID instead. */
  description?: string;
  icon: React.ReactNode;
  disabled: boolean;
  /** Only shown when the user has this feature. */
  feat?: Feature;
};

// The keys are the URL of each section: /user/<key>.
const sections = {
  notifications: {
    title: 'navigation.notifications',
    description: 'profile.sections.notifications',
    icon: <Bell />,
    disabled: false,
  },
  calendar: {
    title: 'profile.calendar.title',
    description: 'profile.sections.calendar',
    icon: <CalendarIcon />,
    disabled: false,
    feat: 'events',
  },
  'tab-bar': {
    title: 'profile.tabBar.title',
    icon: <PanelBottom />,
    disabled: false,
  },
  appearance: {
    title: 'profile.appearance.title',
    icon: <SunMoon />,
    disabled: false,
  },
  playerzone: {
    title: 'profile.tabs.playerzone',
    icon: <Volleyball />,
    disabled: false,
  },
  stats: {
    title: 'profile.stats.title',
    description: 'profile.sections.stats',
    icon: <ChartColumn />,
    disabled: false,
  },
  account: {
    title: 'profile.tabs.account',
    description: 'profile.sections.account',
    icon: <UserIcon />,
    disabled: false,
  },
  password: {
    title: 'profile.password.title',
    icon: <RectangleEllipsis />,
    disabled: false,
  },
  passkeys: {
    title: 'profile.passkeys.title',
    description: 'profile.sections.passkeys',
    icon: <FingerprintPattern />,
    disabled: false,
  },
  testlab: {
    title: 'profile.tabs.testlab',
    description: 'profile.sections.testlab',
    icon: <FlaskConical />,
    disabled: AVAILABLE_FEATURES.length < 1,
  },
} satisfies Record<string, SectionItem>;

type SectionKey = keyof typeof sections;

// Settings people come for first, then the account itself.
const SECTION_GROUPS: SectionKey[][] = [
  ['notifications', 'calendar', 'tab-bar', 'appearance', 'playerzone', 'stats'],
  ['account', 'password', 'passkeys', 'testlab'],
];

const MAX_GROUP_CHIPS = 3;

const SectionRow = ({
  to,
  icon,
  title,
  description,
  descriptionError,
  badge,
  active,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  description?: string;
  descriptionError?: boolean;
  badge?: React.ReactNode;
  active?: boolean;
}) => (
  <Link
    to={to}
    aria-current={active ? 'page' : undefined}
    className={cn(
      'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted',
      active && 'bg-primary/5'
    )}
  >
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-4">
      {icon}
    </span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-sm font-medium">{title}</span>
      {description && (
        <span className={cn('truncate text-xs', descriptionError ? 'text-destructive' : 'text-muted-foreground')}>
          {description}
        </span>
      )}
    </span>
    {badge}
    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
  </Link>
);

// Push state of this device; unknown until the service worker answers, then "On" or "Off".
const PushBadge = () => {
  const { t } = useTranslation();
  const [active, setActive] = useState<boolean | null>(null);
  useEffect(() => {
    isPushActiveOnThisDevice().then(setActive);
  }, []);
  if (active === null) return null;
  return (
    <Badge variant={active ? 'success' : 'secondary'} className="shrink-0">
      {t(active ? 'profile.sections.pushOn' : 'profile.sections.pushOff')}
    </Badge>
  );
};

const User = () => {
  const { t } = useTranslation();
  const { section } = useParams();
  const { user, signOut, hasFeat } = useGrants();
  const isWide = useIsWide();
  const { data: player_data = null } = usePlayer(user);
  const tabBar = useTabBar();
  const { theme } = useTheme();

  const groups = user.groups ?? [];
  const isVisible = (key: SectionKey) => {
    // Trial guests have no email yet, and Supabase only allows passkeys for accounts with one.
    if (key === 'passkeys' && !user.email) return false;
    const item: SectionItem = sections[key];
    return !item.disabled && (!item.feat || hasFeat(item.feat));
  };

  if (section && (!(section in sections) || !isVisible(section as SectionKey))) return <Navigate to="/user" replace />;
  // Wide screens show the overview next to a section, so one is always open there.
  const openKey = (section as SectionKey | undefined) ?? (isWide ? SECTION_GROUPS.flat().find(isVisible) : undefined);

  const sectionPage = openKey && (
    <div>
      <AppBar title={t(sections[openKey].title)} primaryAction={isWide ? null : 'back'} navigateBackPath="/user" />
      <main className="flex-1 size-full pb-safe-bottom">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
          {openKey === 'account' && <AccountTab user={user} />}
          {openKey === 'password' && <ChangePasswordTab />}
          {openKey === 'passkeys' && <PasskeysTab userId={user.id} />}
          {openKey === 'playerzone' && <PlayerzoneTab user={user} player_data={player_data} />}
          {openKey === 'calendar' && <CalendarTab />}
          {openKey === 'notifications' && <NotificationsTab user={user} />}
          {openKey === 'tab-bar' && <TabBarTab user={user} />}
          {openKey === 'stats' && <StatsTab />}
          {openKey === 'appearance' && <AppearanceTab />}
          {openKey === 'testlab' && <TestLabTab />}
        </div>
      </main>
    </div>
  );
  if (sectionPage && !isWide) return sectionPage;

  const describe = (key: SectionKey) => {
    if (key === 'playerzone') {
      if (player_data?.rg_id && player_data.rg_fetch_error) {
        return t(
          player_data.rg_fetch_error === 'invalid_rg_id' || player_data.rg_fetch_error === 'not_found'
            ? 'profile.sections.rgIdNotFound'
            : 'profile.sections.rgDataUnreadable',
          { rgId: player_data.rg_id }
        );
      }
      return player_data?.rg_id
        ? t('profile.sections.rgId', { rgId: player_data.rg_id })
        : t('profile.sections.playerzoneNotLinked');
    }
    if (key === 'tab-bar') {
      return tabBar.slots.flatMap((slot) => (slot ? [tabBar.pages.get(slot)!.label] : [])).join(' · ');
    }
    if (key === 'appearance') return t(`profile.appearance.${theme}`);
    const description: string | undefined = (sections[key] as SectionItem).description;
    return description && t(description);
  };

  const overview = (
    <div>
      <AppBar title={t('navigation.account')} />
      <main className="flex-1 size-full pb-safe-bottom">
        <div className="flex flex-col gap-4 p-4">
          <section className="flex items-center gap-4 rounded-xl border bg-card p-4">
            <Avatar className="size-16 shrink-0">
              <AvatarImage src={user.avatarUrl || undefined} alt={user.displayName} />
              <AvatarFallback className="bg-primary text-lg text-primary-foreground">
                {getInitials(user.displayName || user.name || 'User')}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold leading-tight">{user.displayName}</h1>
                <p className="truncate text-sm text-muted-foreground">{user.name}</p>
              </div>
              {groups.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {groups.slice(0, MAX_GROUP_CHIPS).map((group) => (
                    <Badge key={group.id} variant="outline" className="max-w-full">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: visibleColor(group.color) }}
                      />
                      <span className="truncate">{group.name}</span>
                    </Badge>
                  ))}
                  {groups.length > MAX_GROUP_CHIPS && (
                    <span className="text-xs text-muted-foreground">+{groups.length - MAX_GROUP_CHIPS}</span>
                  )}
                </div>
              )}
            </div>
          </section>

          {SECTION_GROUPS.map((keys) => keys.filter(isVisible))
            .filter((keys) => keys.length > 0)
            .map((keys) => (
              <nav key={keys[0]} className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
                {keys.map((key) => (
                  <SectionRow
                    key={key}
                    to={`/user/${key}`}
                    icon={sections[key].icon}
                    title={t(sections[key].title)}
                    description={describe(key)}
                    descriptionError={key === 'playerzone' && !!player_data?.rg_id && !!player_data.rg_fetch_error}
                    badge={key === 'notifications' ? <PushBadge /> : undefined}
                    active={isWide && key === openKey}
                  />
                ))}
              </nav>
            ))}

          <Button variant="outline" className="max-sm:w-full sm:self-start" onClick={signOut}>
            <LogOut />
            {t('profile.account.logout')}
          </Button>
        </div>
      </main>
    </div>
  );

  return isWide ? <SplitView list={overview} detail={sectionPage} /> : overview;
};

export default User;
