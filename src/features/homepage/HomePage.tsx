import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Has } from '@/hooks/useGrants';
import { queryClient } from '@/lib/queryClient';
import { useEvents } from '@/tanstack/events';
import { useUnreadNotificationCount } from '@/tanstack/notifications';
import { withProfiler } from '@sentry/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnnouncementHomeCard } from '../announcements/AnnouncementHomeCard';
import { useGrants } from '../auth/GrantsContext';
import { BundesligaHomeRow } from '../bundesliga/BundesligaHomeRow';
import { EnablePushCard } from '../push/EnablePushCard';
import { InstallAppCard } from '../pwa/InstallAppCard';
import { JoinGroupFirst, useIsInNoGroup } from '../groups/JoinGroupFirst';
import { TrialHomeSection } from '../trials/TrialHomeSection';
import { AttentionRows } from './AttentionRows';
import { DrinksSection } from './DrinksSection';
import { EventsSection } from './EventsSection';
import { ExploreSection } from './ExploreSection';
import { homeEvents } from './homeEvents';
import { ItemsSection } from './ItemsSection';

/**
 * The start page, from top to bottom: greeting, what needs attention, my next events, and shortcuts to
 * the other features. `homeEvents.ts` decides which events are shown; each section has its own file.
 */
const HomePage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  // eslint-disable-next-line @eslint-react/naming-convention/use-state
  const [now] = useState(() => new Date());

  // The home page always shows what is coming up, whatever the events list is set to.
  const { data: events = [], isLoading, error, refetch } = useEvents('upcoming');
  const { data: unreadCount = 0 } = useUnreadNotificationCount(user);
  const isInNoGroup = useIsInNoGroup();
  const { next, following, unansweredCount } = homeEvents(events, now);

  return (
    <div className="flex flex-col min-h-screen">
      <AppBar className="!border-b !shadow-sm" title={t('home.title')} user={user} />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => queryClient.invalidateQueries({ type: 'active' })}>
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4">
            <Greeting name={user.displayName} now={now} />
            {isInNoGroup && <JoinGroupFirst />}
            <TrialHomeSection />
            <EnablePushCard />
            <InstallAppCard />
            <AnnouncementHomeCard />
            <AttentionRows unansweredCount={unansweredCount} unreadCount={unreadCount} />

            {/* Wider screens: next event, upcoming list and the rest side by side, in the phone's order. */}
            <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start xl:grid-cols-3">
              <Has feat="events">
                <EventsSection
                  next={next}
                  following={following}
                  now={now}
                  isLoading={isLoading}
                  isError={!!error}
                  onRetry={() => refetch()}
                />
              </Has>
              <div className="flex flex-col gap-5">
                <Has feat="bundesliga">
                  <BundesligaHomeRow />
                </Has>
                <Has feat="drinks" perm="drinks.select">
                  <DrinksSection />
                </Has>
                <Has feat="items">
                  <ItemsSection />
                </Has>
                <ExploreSection />
              </div>
            </div>
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

const Greeting = ({ name, now }: { name: string | null | undefined; now: Date }) => {
  const { t, i18n } = useTranslation();
  const today = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);
  return (
    <header className="flex flex-col gap-0.5 px-2">
      <h1 className="text-2xl font-semibold leading-tight">
        {t(greetingKey(now.getHours()))}, {name}
      </h1>
      <p className="text-sm text-muted-foreground first-letter:uppercase">{today}</p>
    </header>
  );
};

const greetingKey = (hour: number) => {
  if (hour < 11) return 'home.greetingMorning';
  if (hour < 18) return 'home.greetingDay';
  return 'home.greetingEvening';
};

export default withProfiler(HomePage);
