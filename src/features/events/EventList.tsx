import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useIsWide } from '@/hooks/use-mobile';
import { useFetchMode } from '@/hooks/useFetchMode';
import { Has } from '@/hooks/useGrants';
import { sendMetricsToSentry } from '@/instrument';
import { useEvents, useOtherEvents, useUpdateAttendanceMutation } from '@/tanstack/events';
import { EventsUserView } from '@/types/supabaseTypes';
import { withProfiler } from '@sentry/react';
import { CalendarCheck, CalendarSearch, CalendarSync, CalendarX, LucideIcon, Plus } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { EventItem, EventItemProps } from './components/EventItem';
import { EventRow } from './components/EventRow';
import { CreateOrUpdateEventDialog } from './dialogs/CreateOrUpdateEventDialog';
import { EventDay, groupEventsByDay } from './eventDays';
import { needsAnswer } from './eventStatus';

type EventView = 'upcoming' | 'open' | 'past' | 'other';

/** Everything a list or table entry needs to know about an event. */
type EventPropsOf = (event: EventsUserView) => EventItemProps;

/**
 * The list of trainings with its tabs: upcoming, still to answer ("open"), past, and events of other groups.
 * Phones show cards, wide screens a table. selectedEventId is the event open next to the list on wide screens.
 */
const EventScreen = ({ selectedEventId }: { selectedEventId?: string }) => {
  const { t, i18n } = useTranslation();
  const { user } = useGrants();
  const isWide = useIsWide();
  const { view, changeView, openCount, events, isLoading, error, refetch } = useEventView();
  const eventProps = useEventProps({ readOnly: view === 'other', selectedEventId });
  const days = useMemo(() => groupEventsByDay(events, i18n.resolvedLanguage), [events, i18n.resolvedLanguage]);

  const content = () => {
    if (isLoading) return <ListSkeleton rows={5} />;
    if (error) {
      return (
        <ListError
          title={t('events.list.loadError')}
          description={error.message}
          retryLabel={t('events.list.reload')}
          onRetry={() => refetch()}
        />
      );
    }
    if (events.length === 0) return <NoEvents view={view} />;
    if (isWide) return <EventTable days={days} eventProps={eventProps} />;
    return <EventCards days={days} eventProps={eventProps} />;
  };

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('events.list.title')} user={user} actions={<EditorActions />} />
      <main className="flex-1 size-full pb-safe-bottom">
        <div className="mx-auto max-w-5xl px-4 pt-3">
          <SegmentedControl<EventView>
            ariaLabel={t('events.list.title')}
            value={view}
            onChange={changeView}
            options={[
              { value: 'upcoming', label: t('events.list.tabUpcoming') },
              { value: 'open', label: t('events.list.tabOpen'), count: openCount },
              { value: 'past', label: t('events.list.tabPast') },
              { value: 'other', label: t('events.list.tabOther') },
            ]}
          />
        </div>
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="mx-auto flex max-w-5xl flex-col gap-2 p-4 pt-2">{content()}</div>
        </PullToRefresh>
      </main>
    </div>
  );
};

/** The chosen tab and its events. Upcoming or past is remembered for the next visit. */
const useEventView = () => {
  const [fetchMode, setFetchMode] = useFetchMode();
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const myEvents = useEvents(fetchMode);
  const otherEvents = useOtherEvents(showOther);
  const { data: events = [], isLoading, error, refetch } = showOther ? otherEvents : myEvents;

  const currentView = (): EventView => {
    if (showOther) return 'other';
    if (fetchMode === 'past') return 'past';
    return onlyOpen ? 'open' : 'upcoming';
  };
  const view = currentView();

  const changeView = (next: EventView) => {
    setShowOther(next === 'other');
    if (next === 'other') return;
    setOnlyOpen(next === 'open');
    setFetchMode(next === 'past' ? 'past' : 'upcoming');
  };

  return {
    view,
    changeView,
    openCount: fetchMode === 'upcoming' ? (myEvents.data ?? []).filter(needsAnswer).length : 0,
    events: view === 'open' ? events.filter(needsAnswer) : events,
    isLoading,
    error,
    refetch,
  };
};

/** Answering and opening an event, the same for cards and table rows. */
const useEventProps = ({
  readOnly,
  selectedEventId,
}: {
  readOnly: boolean;
  selectedEventId?: string;
}): EventPropsOf => {
  const { user } = useGrants();
  const navigate = useNavigate();
  const updateAttendance = useUpdateAttendanceMutation();
  // An answer queued offline (paused) already shows as given.
  const updatingEventId =
    updateAttendance.isPending && !updateAttendance.isPaused ? updateAttendance.context?.event.id : undefined;

  return (event) => ({
    event,
    readOnly,
    selected: event.id === selectedEventId,
    attendanceUpdating: event.id === updatingEventId,
    attendEvent: () => {
      updateAttendance.mutate({ event, user, newState: 'Attending' });
      sendMetricsToSentry('event_attend_from_list', 1);
    },
    declineEvent: () => {
      updateAttendance.mutate({ event, user, newState: 'Declined' });
      sendMetricsToSentry('event_decline_from_list', 1);
    },
    onClick: () => navigate(`/training/event/${event.id}`),
  });
};

/** Buttons in the app bar for people who may edit events. */
const EditorActions = () => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  return (
    <Has perm={'event.edit'}>
      <Button
        variant={'ghost'}
        size={'icon-lg'}
        aria-label={t('events.list.create')}
        onClick={() => dialogs.open(CreateOrUpdateEventDialog, { option: 'InsertEvent' })}
      >
        <Plus />
      </Button>
      <Button
        variant={'ghost'}
        size={'icon-lg'}
        aria-label={t('events.list.recurring')}
        onClick={() => navigate('/training/recurringEvents')}
      >
        <CalendarSync />
      </Button>
    </Has>
  );
};

/** What an empty tab says, as keys below events.list. */
const EMPTY_TEXTS: Record<EventView, { icon: LucideIcon; title: string; description: string }> = {
  upcoming: { icon: CalendarX, title: 'empty', description: 'emptyDescription' },
  open: { icon: CalendarCheck, title: 'allAnswered', description: 'allAnsweredDescription' },
  past: { icon: CalendarX, title: 'empty', description: 'emptyPast' },
  other: { icon: CalendarSearch, title: 'emptyOther', description: 'emptyOtherDescription' },
};

const NoEvents = ({ view }: { view: EventView }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { icon: Icon, title, description } = EMPTY_TEXTS[view];

  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{t(`events.list.${title}`)}</EmptyTitle>
        <EmptyDescription>{t(`events.list.${description}`)}</EmptyDescription>
        {view === 'upcoming' && <EmptyDescription>{t('events.list.joinGroupHint')}</EmptyDescription>}
      </EmptyHeader>
      {view === 'upcoming' && <Button onClick={() => navigate('/groups/list')}>{t('events.list.joinGroup')}</Button>}
    </Empty>
  );
};

const EventCards = ({ days, eventProps }: { days: EventDay[]; eventProps: EventPropsOf }) =>
  days.map((day) => (
    <section key={day.key} className="flex w-full flex-col gap-2">
      <ListSectionHeader title={day.title} count={day.events.length} />
      {day.events.map((event) => (
        <EventItem key={event.id} {...eventProps(event)} />
      ))}
    </section>
  ));

const EventTable = ({ days, eventProps }: { days: EventDay[]; eventProps: EventPropsOf }) => {
  const { t } = useTranslation();
  return (
    <div className="@container overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="pl-4">{t('events.list.columnDate')}</TableHead>
            <TableHead>{t('events.list.columnEvent')}</TableHead>
            <TableHead className="hidden @2xl:table-cell">{t('events.list.columnGroup')}</TableHead>
            <TableHead>{t('events.list.columnPlaces')}</TableHead>
            <TableHead className="pr-4">{t('events.list.columnAnswer')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {days.map((day) => (
            <Fragment key={day.key}>
              <TableRow className="bg-muted/20 hover:bg-muted/20">
                <TableCell
                  colSpan={5}
                  className="pl-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {day.title} · {day.events.length}
                </TableCell>
              </TableRow>
              {day.events.map((event) => (
                <EventRow key={event.id} {...eventProps(event)} />
              ))}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export default withProfiler(EventScreen);
