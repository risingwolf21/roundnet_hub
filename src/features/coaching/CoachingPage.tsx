import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl, SideBarTone } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useGrants } from '@/features/auth/GrantsContext';
import { EventItem, EventRow } from '@/features/events/components/EventItem';
import { useIsWide } from '@/hooks/use-mobile';
import { userErrorMessage } from '@/lib/userError';
import { cn } from '@/lib/utils';
import { useCoachingEvents, useTrainers, useUpdateAttendanceMutation } from '@/tanstack/events';
import { eventHasStarted, EventsUserView } from '@/types/supabaseTypes';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import groupBy from 'lodash.groupby';
import { CalendarCheck, CalendarX, Megaphone } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';

type CoachView = 'all' | 'open' | 'mine';

const ATTENDING = ['Attending', 'AttendingAsTrial'];

/** Coaches see the upcoming trainings of every group they can see, who coaches them, and take one with one tap. */
const CoachingPage = ({ selectedEventId }: { selectedEventId?: string }) => {
  const { t, i18n } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const isWide = useIsWide();
  const [view, setView] = useState<CoachView>('all');
  // eslint-disable-next-line @eslint-react/naming-convention/use-state
  const [today] = useState(() => new Date());

  const { data: allEvents = [], isLoading, error, refetch } = useCoachingEvents();
  // Events switched to "Trainer benötigt" off (e.g. a Christmas party) are not listed.
  const events = useMemo(() => allEvents.filter((x) => x.needs_trainer !== false), [allEvents]);
  const eventIds = useMemo(() => events.map((x) => x.id), [events]);
  const trainers = useTrainers(eventIds);
  const updateAttendance = useUpdateAttendanceMutation();

  // Own answer from the event (changes right away when tapping), the others from the trainer query.
  const coachesOf = (event: EventsUserView): string[] | undefined => {
    if (!trainers.data) return undefined;
    const others = trainers.data
      .filter((x) => x.event === event.id && x.user.id !== user.id)
      .map((x) => x.user.name ?? '');
    return event.user_state === 'AttendingAsTrainer' ? [t('coaching.you'), ...others] : others;
  };
  const isOpen = (event: EventsUserView) => !event.isCancelled && coachesOf(event)?.length === 0;
  const isMine = (event: EventsUserView) => event.user_state === 'AttendingAsTrainer';

  const openCount = events.filter(isOpen).length;
  const visibleEvents = view === 'open' ? events.filter(isOpen) : view === 'mine' ? events.filter(isMine) : events;
  const eventsByDay = Object.entries(groupBy(visibleEvents, (x) => format(x.startingDateTime, 'yyyy-MM-dd')));

  // Same day titles as the training list, e.g. "Today · Thursday, 5 June".
  const dayTitle = (key: string) => {
    const day = parseISO(key);
    const full = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(day);
    const offset = differenceInCalendarDays(day, today);
    if (Math.abs(offset) > 1) return full;
    const relative = new Intl.RelativeTimeFormat(i18n.resolvedLanguage, { numeric: 'auto' }).format(offset, 'day');
    return `${relative.charAt(0).toLocaleUpperCase(i18n.resolvedLanguage)}${relative.slice(1)} · ${full}`;
  };

  const answer = (event: EventsUserView, newState: EventAttendance, onSuccess?: () => void) =>
    updateAttendance.mutate(
      { event, user, newState },
      {
        onSuccess,
        onError: (e) => toast.error(userErrorMessage(e, 'coaching.updateError')),
      }
    );

  const take = (event: EventsUserView) => {
    const previous = event.user_state ?? 'Unanswered';
    answer(event, 'AttendingAsTrainer', () =>
      toast.success(
        t('coaching.taken', {
          title: event.title,
          date: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }).format(new Date(event.startingDateTime)),
        }),
        { action: { label: t('coaching.undo'), onClick: () => answer(event, previous) } }
      )
    );
  };

  const busy = (event: EventsUserView) =>
    updateAttendance.isPending && !updateAttendance.isPaused && updateAttendance.context?.event.id === event.id;

  const places = (event: EventsUserView) =>
    event.maxAttendees ? `${event.attending_count ?? 0} / ${event.maxAttendees}` : String(event.attending_count ?? 0);

  const tone = (event: EventsUserView): SideBarTone =>
    event.isCancelled ? 'neutral' : isMine(event) ? 'success' : isOpen(event) ? 'warning' : 'neutral';

  const coachLine = (event: EventsUserView) => {
    const coaches = coachesOf(event);
    if (event.isCancelled || !coaches) return null;
    return (
      <span
        className={cn(
          'flex min-w-0 items-center gap-1.5 text-xs',
          coaches.length ? 'text-foreground' : 'font-medium text-warning'
        )}
      >
        <Megaphone className={cn('size-3.5 shrink-0', coaches.length ? 'text-muted-foreground' : 'text-warning')} />
        <span className="truncate">{coaches.length ? coaches.join(', ') : t('coaching.noCoach')}</span>
      </span>
    );
  };

  // Cancelled events show the list's "Abgesagt" badge (no action), started ones nothing to tap.
  const action = (event: EventsUserView) => {
    if (event.isCancelled) return undefined;
    if (isMine(event)) {
      return (
        <Badge variant="success">
          <Megaphone />
          {t('events.item.trainer')}
        </Badge>
      );
    }
    return (
      <Button
        variant="outline"
        size="icon-lg"
        className="size-10"
        aria-label={t('coaching.take')}
        disabled={eventHasStarted(event)}
        onClick={(e) => {
          take(event);
          e.stopPropagation();
        }}
      >
        {busy(event) ? <Spinner /> : <Megaphone className="size-5" />}
      </Button>
    );
  };

  const empty =
    view === 'open'
      ? { icon: <CalendarCheck />, title: t('coaching.allCovered'), description: t('coaching.allCoveredDescription') }
      : view === 'mine'
        ? { icon: <CalendarX />, title: t('coaching.noneMine'), description: t('coaching.noneMineDescription') }
        : { icon: <CalendarX />, title: t('coaching.empty'), description: t('coaching.emptyDescription') };

  const open = (event: EventsUserView) => navigate('/coaching/event/' + event.id);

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
              { value: 'open', label: t('coaching.tabOpen'), count: openCount },
              { value: 'mine', label: t('coaching.tabMine') },
            ]}
          />
        </div>
        <PullToRefresh onRefresh={() => Promise.all([refetch(), trainers.refetch()])}>
          <div className="mx-auto flex max-w-5xl flex-col gap-2 p-4 pt-2">
            {isLoading && <ListSkeleton rows={5} />}

            {!isLoading && error && (
              <ListError
                title={t('coaching.loadError')}
                description={error.message}
                retryLabel={t('events.list.reload')}
                onRetry={() => refetch()}
              />
            )}

            {!isLoading && !error && visibleEvents.length === 0 && (
              <Empty className="mt-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">{empty.icon}</EmptyMedia>
                  <EmptyTitle>{empty.title}</EmptyTitle>
                  <EmptyDescription>{empty.description}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}

            {!isLoading && !error && isWide && visibleEvents.length > 0 && (
              <div className="@container overflow-hidden rounded-xl border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="pl-4">{t('events.list.columnDate')}</TableHead>
                      <TableHead>{t('events.list.columnEvent')}</TableHead>
                      <TableHead className="hidden @2xl:table-cell">{t('events.list.columnGroup')}</TableHead>
                      <TableHead>{t('events.list.columnPlaces')}</TableHead>
                      <TableHead>{t('coaching.columnTrainer')}</TableHead>
                      <TableHead className="pr-4" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {eventsByDay.map(([key, value]: [string, EventsUserView[]]) => [
                      <TableRow key={key} className="bg-muted/20 hover:bg-muted/20">
                        <TableCell
                          colSpan={6}
                          className="pl-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                        >
                          {dayTitle(key)} · {value.length}
                        </TableCell>
                      </TableRow>,
                      ...value.map((event) => (
                        <EventRow
                          key={event.id}
                          event={event}
                          readOnly
                          selected={event.id === selectedEventId}
                          attendanceUpdating={busy(event)}
                          attendEvent={() => {}}
                          declineEvent={() => {}}
                          extra={coachLine(event)}
                          action={action(event)}
                          onClick={() => open(event)}
                        />
                      )),
                    ])}
                  </TableBody>
                </Table>
              </div>
            )}

            {!isLoading &&
              !error &&
              !isWide &&
              eventsByDay.map(([key, value]: [string, EventsUserView[]]) => (
                <section key={key} className="flex w-full flex-col gap-2">
                  <ListSectionHeader title={dayTitle(key)} count={value.length} />
                  {value.map((event) => (
                    <EventItem
                      key={event.id}
                      event={event}
                      readOnly
                      selected={event.id === selectedEventId}
                      attendanceUpdating={busy(event)}
                      attendEvent={() => {}}
                      declineEvent={() => {}}
                      tone={tone(event)}
                      groupDetail={places(event)}
                      extra={
                        <>
                          {coachLine(event)}
                          {!event.isCancelled &&
                            !isMine(event) &&
                            event.user_state &&
                            ATTENDING.includes(event.user_state) && (
                              <span className="text-xs text-muted-foreground">{t('coaching.playerHint')}</span>
                            )}
                        </>
                      }
                      action={action(event)}
                      onClick={() => open(event)}
                    />
                  ))}
                </section>
              ))}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default CoachingPage;
