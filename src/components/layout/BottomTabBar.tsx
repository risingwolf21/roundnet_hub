import { useAdminAttention } from '@/features/admin/useAdminAttention';
import { useAdminTools } from '@/features/admin/useAdminTools';
import { useSwipeToClose } from '@/hooks/useSwipeToClose';
import { cn } from '@/lib/utils';
import { ChevronRight, Home, Menu } from 'lucide-react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import {
  appVersion,
  formatBadge,
  NavGate,
  NavItem,
  useNavCategories,
  useOpenJoinRequests,
  useUnreadNotifications,
} from './navigation';
import { activeTabPath, TabKey } from './tabBarChoice';
import { useTabBar } from './useTabBar';

const isOn = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

const CountBadge = ({ count, className }: { count: number; className?: string }) => (
  <span
    className={cn(
      'bg-destructive ring-background absolute flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] leading-none font-semibold text-white ring-2',
      className
    )}
  >
    {formatBadge(count)}
  </span>
);

type TabProps = {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  badge?: React.ReactNode;
} & ({ to: string; onClick?: never } | { to?: never; onClick: () => void });

const Tab = ({ label, icon, active, badge, to, onClick }: TabProps) => {
  const className = cn(
    'flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium select-none',
    active ? 'text-primary font-semibold' : 'text-muted-foreground'
  );
  const content = (
    <>
      <span
        className={cn(
          'relative flex h-8 w-14 items-center justify-center rounded-full transition-colors [&_svg]:size-[22px]',
          active && 'bg-primary/10'
        )}
      >
        {icon}
        {badge}
      </span>
      <span className="max-w-full truncate px-0.5">{label}</span>
    </>
  );
  return to ? (
    <Link to={to} aria-current={active ? 'page' : undefined} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-haspopup="dialog" className={className}>
      {content}
    </button>
  );
};

/** Tab bar at the bottom of the screen on phones. Wider screens use the sidebar instead. */
export function BottomTabBar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const unread = useUnreadNotifications();
  const joinRequests = useOpenJoinRequests();
  const { payments } = useAdminAttention();
  const [moreOpen, setMoreOpen] = useState(false);
  const { slots, pages } = useTabBar();
  const tabs = slots.flatMap((key) => (key ? [pages.get(key)!] : []));
  const onBar = (key: TabKey) => slots.includes(key);

  const onHome = isOn(pathname, '/home');
  const activeTab = activeTabPath(
    pathname,
    tabs.map((tab) => tab.path)
  );
  // Counts of pages without a tab show up as a dot on "Mehr".
  const moreAttention =
    payments > 0 || (!onBar('groups') && joinRequests > 0) || (!onBar('notifications') && unread > 0);

  return (
    <>
      <nav
        aria-label={t('navigation.tabs.label')}
        className="bg-header/80 fixed inset-x-0 bottom-0 z-40 flex border-t pb-safe-bottom pl-safe-left pr-safe-right backdrop-blur-md md:hidden"
      >
        <Tab to="/home" label={t('navigation.tabs.home')} icon={<Home />} active={onHome && !moreOpen} />
        {tabs.map((tab) => (
          <Tab
            key={tab.key}
            to={`/${tab.path}`}
            label={tab.label}
            icon={tab.icon}
            active={activeTab === tab.path && !moreOpen}
            badge={!!tab.badge && <CountBadge count={tab.badge} className="-top-1 left-8" />}
          />
        ))}
        <Tab
          onClick={() => setMoreOpen(true)}
          label={t('navigation.tabs.more')}
          icon={<Menu />}
          // Pages without a tab of their own (drinks, groups, admin, …) belong to "Mehr".
          active={moreOpen || !(onHome || activeTab)}
          badge={
            moreAttention && (
              <span
                aria-label={t('navigation.tabs.moreAttention')}
                className="bg-destructive ring-background absolute top-0.5 left-9 size-2.5 rounded-full ring-2"
              />
            )
          }
        />
      </nav>
      <MorePanel open={moreOpen} onOpenChange={setMoreOpen} tabPaths={tabs.map((tab) => tab.path)} />
    </>
  );
}

/** Everything without a tab, as a panel that slides up from the bottom. Drag it down to close it. */
function MorePanel({
  open,
  onOpenChange,
  tabPaths,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tabPaths: string[];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const categories = useNavCategories();
  const swipe = useSwipeToClose(() => onOpenChange(false));

  const byKey = (key: string) => categories.find((category) => category.key === key)!;
  // Konto (from the header list) and every feature page that has no tab right now.
  const features = ['headerList', 'drinksList', 'mainList'].map(byKey);
  const withoutTab = (item: NavItem) => item.path !== 'home' && !tabPaths.includes(item.path ?? '');
  // Only there for people with at least one admin tool.
  const adminOverview = categories.find((category) => category.key === 'adminList')?.children[0];
  const adminTools = useAdminTools().flatMap((group) => group.items);
  const [help, refresh] = byKey('infoList').children;

  // The page you are on is marked, like in the sidebar (sub-pages count, e.g. /admin/users → Übersicht).
  const isCurrent = (item: NavItem) => !!item.path && isOn(pathname, `/${item.path}`);

  const openPage = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const go = (item: NavItem) => {
    if (item.path) {
      openPage(`/${item.path}`);
    } else {
      item.onClick?.();
    }
  };

  return (
    // The swipe offset stays during the close animation (it starts where the finger let go) and is cleared once
    // the panel is gone, so the next open starts at the top again.
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) swipe.reset();
      }}
    >
      <DialogContent variant="drawer" className="bg-background md:hidden" style={swipe.style} {...swipe.handlers}>
        <div aria-hidden className="bg-muted-foreground/30 mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full" />
        <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-2 pb-4">
          <div className="flex flex-col">
            <DialogTitle className="text-base">{t('navigation.tabs.more')}</DialogTitle>
            <DialogDescription className="sr-only">{t('navigation.tabs.moreDescription')}</DialogDescription>
          </div>

          <div className="grid grid-cols-4 gap-x-1 gap-y-4">
            {features.map((category) => (
              <NavGate key={category.key} permission={category.permission}>
                {category.children.filter(withoutTab).map((item) => (
                  <NavGate key={item.path} permission={item.permission}>
                    <button
                      type="button"
                      onClick={() => go(item)}
                      aria-current={isCurrent(item) ? 'page' : undefined}
                      className="aria-[current=page]:text-primary flex min-w-0 flex-col items-center gap-1.5 text-center text-xs font-medium aria-[current=page]:font-semibold"
                    >
                      <span
                        className={cn(
                          'relative flex size-13 items-center justify-center rounded-2xl [&_svg]:size-[22px]',
                          isCurrent(item) ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
                        )}
                      >
                        {item.icon}
                        {!!item.badge && <CountBadge count={item.badge} className="-top-1.5 -right-1.5" />}
                      </span>
                      <span className="w-full truncate">{item.title}</span>
                    </button>
                  </NavGate>
                ))}
              </NavGate>
            ))}
          </div>

          {adminOverview && (
            <section className="flex flex-col gap-3 border-t pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  {t('navigation.adminHeader')}
                </h3>
                <button
                  type="button"
                  onClick={() => go(adminOverview)}
                  aria-current={pathname === '/admin' ? 'page' : undefined}
                  className="text-primary flex min-h-10 items-center gap-0.5 text-xs font-medium aria-[current=page]:font-bold"
                >
                  {adminOverview.title}
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-x-1 gap-y-4">
                {adminTools.map(({ title, icon: Icon, path, badge }) => {
                  const current = isOn(pathname, path);
                  return (
                    <button
                      key={path}
                      type="button"
                      onClick={() => openPage(path)}
                      aria-current={current ? 'page' : undefined}
                      className="aria-[current=page]:text-primary flex min-w-0 flex-col items-center gap-1.5 text-center text-xs font-medium aria-[current=page]:font-semibold"
                    >
                      {/* Grey, so admin tools read as their own section next to the club-coloured features. */}
                      <span
                        className={cn(
                          'relative flex size-13 items-center justify-center rounded-2xl [&_svg]:size-[22px]',
                          current ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
                        )}
                      >
                        <Icon />
                        {!!badge && <CountBadge count={badge} className="-top-1.5 -right-1.5" />}
                      </span>
                      <span className="line-clamp-2 w-full hyphens-auto">{title}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <div className="flex flex-col border-t pt-1">
            <PanelRow item={help} current={isCurrent(help)} onClick={() => go(help)} chevron />
            <PanelRow
              item={refresh}
              onClick={() => go(refresh)}
              end={<span className="text-muted-foreground text-xs">{appVersion()}</span>}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const PanelRow = ({
  item,
  onClick,
  chevron,
  end,
  current,
}: {
  item: NavItem;
  onClick: () => void;
  chevron?: boolean;
  end?: React.ReactNode;
  current?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={current ? 'page' : undefined}
    className="aria-[current=page]:text-primary flex min-h-12 items-center gap-3 text-left text-sm font-medium aria-[current=page]:font-semibold"
  >
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4',
        current ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
      )}
    >
      {item.icon}
    </span>
    <span className="min-w-0 flex-1 truncate">{item.title}</span>
    {end}
    {chevron && <ChevronRight className="text-muted-foreground size-4" />}
  </button>
);
