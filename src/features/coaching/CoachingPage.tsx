import { ListError, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useGrants } from '@/features/auth/GrantsContext';
import { groupEventsByDay } from '@/features/events/eventDays';
import { useIsWide } from '@/hooks/use-mobile';
import type { EventsUserView } from '@/types/supabaseTypes';
import { CalendarCheck, CalendarX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { TrainingCards } from './TrainingCards';
import { TrainingTable } from './TrainingTable';
import { useCoaching, type Coaching } from './useCoaching';

/** All trainings, those without a coach, or those I coach. */
type CoachView = 'all' | 'open' | 'mine';

/**
 * Coaches see the upcoming trainings of every group they can see, who coaches them, and take one with
 * one tap. `useCoaching` holds the data and rules; phones show cards, wide screens a table.
 */
const CoachingPage = ({ selectedEventId }: { selectedEventId?: string }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const [view, setView] = useState<CoachView>('all');
  const coaching = useCoaching();

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('coaching.title')} user={user} />
      <main className="size-full flex-1 pb-safe-bottom">
        <div className="mx-auto max-w-5xl px-4 pt-3">
          <SegmentedControl<CoachView>
            ariaLabel={t('coaching.title')}
            value={view}
            onChange={setView}
            options={[
              { value: 'all', label: t('coaching.tabAll') },
              { value: 'open', label: t('coaching.tabOpen'), count: coaching.events.filter(coaching.isOpen).length },
              { value: 'mine', label: t('coaching.tabMine') },
            ]}
          />
        </div>
        <PullToRefresh onRefresh={coaching.reloadAll}>
          <div className="mx-auto flex max-w-5xl flex-col gap-2 p-4 pt-2">
            <Trainings coaching={coaching} view={view} selectedEventId={selectedEventId} />
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

const Trainings = ({
  coaching,
  view,
  selectedEventId,
}: {
  coaching: Coaching;
  view: CoachView;
  selectedEventId: string | undefined;
}) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const isWide = useIsWide();

  if (coaching.isLoading) return <ListSkeleton rows={5} />;
  if (coaching.error) {
    return (
      <ListError
        title={t('coaching.loadError')}
        description={coaching.error.message}
        retryLabel={t('events.list.reload')}
        onRetry={() => coaching.reloadEvents()}
      />
    );
  }

  const events = eventsOfView(coaching, view);
  if (events.length === 0) return <NoTrainings view={view} />;

  const TrainingList = isWide ? TrainingTable : TrainingCards;
  return (
    <TrainingList
      days={groupEventsByDay(events, i18n.resolvedLanguage)}
      coaching={coaching}
      selectedEventId={selectedEventId}
      onOpen={(event) => navigate('/coaching/event/' + event.id)}
    />
  );
};

const eventsOfView = ({ events, isOpen, isMine }: Coaching, view: CoachView): EventsUserView[] => {
  if (view === 'open') return events.filter(isOpen);
  if (view === 'mine') return events.filter(isMine);
  return events;
};

const NoTrainings = ({ view }: { view: CoachView }) => {
  const { t } = useTranslation();
  const texts = {
    all: { title: t('coaching.empty'), description: t('coaching.emptyDescription') },
    open: { title: t('coaching.allCovered'), description: t('coaching.allCoveredDescription') },
    mine: { title: t('coaching.noneMine'), description: t('coaching.noneMineDescription') },
  };
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">{view === 'open' ? <CalendarCheck /> : <CalendarX />}</EmptyMedia>
        <EmptyTitle>{texts[view].title}</EmptyTitle>
        <EmptyDescription>{texts[view].description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

export default CoachingPage;
