import { PullToRefresh } from '@/components/PullToRefresh';
import { ShareButton } from '@/components/ShareButton';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDialogs } from '@/contexts/DialogsProvider';
import { trialAttendanceError } from '@/features/trials/trialErrors';
import { useIsWide } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { Has } from '@/hooks/useGrants';
import {
  useAttendance,
  useBringItems,
  useCancelTrainingMutation,
  useComments,
  useDeleteTrainingMutation,
  useEvent,
  useEventMatches,
  useUpdateAttendanceMutation,
} from '@/tanstack/events';
import {
  answerDeadlineExpired,
  answerNotOpenYet,
  eventHasStarted,
  eventInThePast,
  EventsUserView,
  isMemberOfEventGroup,
  maxAttendeesExceeded,
} from '@/types/supabaseTypes';
import { formatSafeDateFromDatabase } from '@/utils';
import { captureException } from '@sentry/react';
import { isBefore } from 'date-fns';
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  EllipsisVertical,
  Hourglass,
  InfoIcon,
  MapPin,
  Megaphone,
  Pencil,
  Send,
  SquareArrowRightExit,
  Trash2,
  Volleyball,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { TFunction } from 'node_modules/i18next/typescript/t';
import { Trans, useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useGrants } from '../../auth/GrantsContext';
import { ConstellationCreationDialog } from '../dialogs/ConstellationsCreationDialog';
import { CreateOrUpdateEventDialog } from '../dialogs/CreateOrUpdateEventDialog';
import { DeleteEventDialog } from '../dialogs/DeleteEventDialog';
import { EditEventOptionsDialog } from '../dialogs/EditEventOptionsDialog';
import { PlaceType } from '../types';
import { AttendanceSummary } from './AttendanceSummary';
import { eventDateTimeLabels } from './eventDateTime';
import { InfoRow } from './InfoRow';
import { summarizeRequiredItems } from '../requiredItems';
import { RequiredItems } from './RequiredItems';
import AttendanceTab from './tabs/AttendanceTab';
import BringItemsTab from './tabs/BringItemsTab';
import CommentsTab from './tabs/CommentsTab';
import EventDetailsTab, { EventWeatherData } from './tabs/EventDetailsTab';
import MatchesTab from './tabs/MatchesTab';
import { userErrorMessage } from '@/lib/userError';

const routeUrl = (place: string, parsed: PlaceType | null) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(parsed ? `${parsed.lat},${parsed.lon}` : place)}`;

type EventInformationProps = {
  event: EventsUserView;
  selectedEventPlace: PlaceType | null;
  keyHolders: FullItemHolder[];
  t: TFunction;
};

const statusOf = (state: EventsUserView['user_state']) => {
  switch (state) {
    case 'Attending':
      return { key: 'statusAttending', variant: 'success' as const };
    case 'AttendingAsTrainer':
      return { key: 'statusTrainer', variant: 'success' as const };
    case 'AttendingAsTrial':
      return { key: 'statusTrial', variant: 'success' as const };
    case 'Declined':
      return { key: 'statusDeclined', variant: 'error' as const };
    case 'Waiting':
    case 'WaitingAsTrial':
      return { key: 'statusWaiting', variant: 'info' as const };
    case 'RequestedAttendance':
      return { key: 'statusRequested', variant: 'info' as const };
    default:
      return { key: 'statusNone', variant: 'outline' as const };
  }
};

/** The chosen answer, shown in place of its button: a full-width chip in the button's colour. */
const AnswerChip = ({
  variant,
  icon: Icon,
  label,
}: {
  variant: 'success' | 'error' | 'info';
  icon: LucideIcon;
  label: string;
}) => (
  <Badge variant={variant} className="h-8 w-auto min-w-0 flex-1 gap-1.5 text-sm [&>svg]:size-4!">
    <Icon aria-hidden="true" />
    <span className="truncate">{label}</span>
  </Badge>
);

const EventInformationAttendanceState = ({ event }: Pick<EventInformationProps, 'event'>) => {
  const { user } = useGrants();
  const { t } = useTranslation();
  const updateAttendance = useUpdateAttendanceMutation();
  const { data: attendance = [] } = useAttendance(event.id);

  // An answer queued offline (paused) already shows as given, so it doesn't keep the buttons busy.
  const busy = updateAttendance.isPending && !updateAttendance.isPaused;
  const pendingState = busy ? updateAttendance.variables?.newState : undefined;
  const status = statusOf(event.user_state);
  const isOver = eventInThePast(event);
  const locked = event.isCancelled || isOver || eventHasStarted(event) || answerNotOpenYet(event);

  const changeAttendance = (newState: EventAttendance) => {
    updateAttendance.mutate(
      { user, event, newState },
      {
        onError: (error) => {
          // Trial rules already get their own message from the mutation.
          if (!trialAttendanceError(error))
            toast.error(userErrorMessage(error, 'events.information.attendanceUpdateError'));
        },
      }
    );
  };

  const waitingState =
    event.user_state === 'Waiting' || event.user_state === 'WaitingAsTrial' ? event.user_state : null;
  const waitingList = waitingState
    ? attendance.filter((x) => x.state === waitingState).sort((a, b) => (isBefore(a.lastUpdate, b.lastUpdate) ? -1 : 1))
    : [];

  const full = maxAttendeesExceeded(event, attendance);
  const deadlinePassed = answerDeadlineExpired(event);
  // Someone who already attends keeps the attend chip; waiting list and request are for everyone else.
  const attendingNow = event.user_state === 'Attending' || event.user_state === 'AttendingAsTrial';

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">{t('events.information.yourAttendance')}</p>
          {/* While answering is possible, the chosen answer shows as a chip in place of its button. */}
          {isOver && <Badge variant={status.variant}>{t(`events.information.${status.key}`)}</Badge>}
        </div>

        {waitingState && (
          <Alert variant="info">
            <InfoIcon />
            <AlertTitle>{t('events.information.waitingList')}</AlertTitle>
            <AlertDescription>
              {t('events.information.waitingListAccepted', {
                place: waitingList.findIndex((x) => x.user.id === user.id) + 1,
                waitingListLength: waitingList.length,
              })}
            </AlertDescription>
            <AlertAction>
              <Button
                variant="outline"
                aria-label={t('events.information.leaveWaitingList')}
                disabled={busy}
                onClick={() => changeAttendance('Declined')}
              >
                {pendingState === 'Declined' ? <Spinner /> : <SquareArrowRightExit />}
              </Button>
            </AlertAction>
          </Alert>
        )}

        {!isOver && (
          <Has perm={'event.signup'}>
            <div className="flex gap-2">
              {full && !deadlinePassed && !attendingNow ? (
                waitingState ? (
                  <AnswerChip variant="info" icon={Hourglass} label={t('events.information.waitingList')} />
                ) : (
                  <Button
                    onClick={() => changeAttendance('Waiting')}
                    variant="outline"
                    className="flex-1"
                    disabled={busy || locked}
                  >
                    {pendingState === 'Waiting' ? <Spinner /> : <Hourglass className="size-4" />}
                    {t('events.information.waitingList')}
                  </Button>
                )
              ) : deadlinePassed && !attendingNow ? (
                event.user_state === 'RequestedAttendance' ? (
                  <AnswerChip variant="info" icon={Send} label={t('events.information.statusRequested')} />
                ) : (
                  <Button
                    onClick={() => changeAttendance('RequestedAttendance')}
                    variant="outline"
                    className="flex-1"
                    disabled={busy || locked}
                  >
                    {pendingState === 'RequestedAttendance' ? <Spinner /> : <Send className="size-4" />}
                    {t('events.information.requestAttendance')}
                  </Button>
                )
              ) : attendingNow ? (
                <AnswerChip variant="success" icon={CheckCircle2} label={t('events.information.statusAttending')} />
              ) : (
                <Button
                  onClick={() => changeAttendance('Attending')}
                  variant="outline"
                  className="flex-1"
                  disabled={busy || locked}
                >
                  {pendingState === 'Attending' ? <Spinner /> : <CheckCircle2 className="size-4" />}
                  {t('events.information.attend')}
                </Button>
              )}
              {event.user_state === 'Declined' ? (
                <AnswerChip variant="error" icon={XCircle} label={t('events.information.statusDeclined')} />
              ) : (
                <Button
                  onClick={() => changeAttendance('Declined')}
                  variant="outline"
                  className="flex-1"
                  disabled={busy || locked}
                >
                  {pendingState === 'Declined' && !waitingState ? <Spinner /> : <XCircle className="size-4" />}
                  {t('events.information.decline')}
                </Button>
              )}
            </div>
          </Has>
        )}

        {!isOver && (
          <Has perm={'event.signup.trainer'}>
            {event.user_state === 'AttendingAsTrainer' ? (
              <AnswerChip variant="success" icon={Megaphone} label={t('events.information.statusTrainer')} />
            ) : (
              <Button
                onClick={() => changeAttendance('AttendingAsTrainer')}
                variant="outline"
                disabled={busy || locked}
              >
                {pendingState === 'AttendingAsTrainer' ? <Spinner /> : <Megaphone className="size-4" />}
                {t('events.information.attendAsTrainer')}
              </Button>
            )}
          </Has>
        )}

        <div className="border-t pt-3">
          <AttendanceSummary event={event} attendance={attendance} showAnswerWindow={!isOver} />
        </div>
      </CardContent>
    </Card>
  );
};

/**
 * A coach who is no member of the event's group (sees it through the parent group) takes the training
 * as trainer here, or withdraws. The database allows only these answers for them.
 */
const CoachAttendanceState = ({ event }: Pick<EventInformationProps, 'event'>) => {
  const { user } = useGrants();
  const { t } = useTranslation();
  const updateAttendance = useUpdateAttendanceMutation();
  const busy = updateAttendance.isPending && !updateAttendance.isPaused;
  const pendingState = busy ? updateAttendance.variables?.newState : undefined;
  const locked = event.isCancelled || eventHasStarted(event) || answerNotOpenYet(event);
  const trainer = event.user_state === 'AttendingAsTrainer';

  const changeAttendance = (newState: EventAttendance) =>
    updateAttendance.mutate(
      { user, event, newState },
      { onError: (error) => toast.error(userErrorMessage(error, 'events.information.attendanceUpdateError')) }
    );

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">{t('coaching.eventCardTitle')}</p>
          <p className="text-xs text-muted-foreground">{t('coaching.eventCardHint')}</p>
        </div>
        <div className="flex gap-2">
          {trainer ? (
            <AnswerChip variant="success" icon={Megaphone} label={t('events.information.statusTrainer')} />
          ) : (
            <Button
              onClick={() => changeAttendance('AttendingAsTrainer')}
              variant="outline"
              className="flex-1"
              disabled={busy || locked}
            >
              {pendingState === 'AttendingAsTrainer' ? <Spinner /> : <Megaphone className="size-4" />}
              {t('events.information.attendAsTrainer')}
            </Button>
          )}
          {trainer && (
            <Button
              onClick={() => changeAttendance('Declined')}
              variant="outline"
              className="flex-1"
              disabled={busy || locked}
            >
              {pendingState === 'Declined' ? <Spinner /> : <XCircle className="size-4" />}
              {t('events.information.decline')}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export const EventInformation = ({ event, selectedEventPlace, keyHolders }: EventInformationProps) => {
  const { t, i18n } = useTranslation();
  // On wide screens the event list stays visible next to the event, so there is nothing to go back to.
  const isWide = useIsWide();
  const updateAttendance = useUpdateAttendanceMutation();
  const cancelTrainingMutation = useCancelTrainingMutation();
  const deleteTrainingMutation = useDeleteTrainingMutation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const dialogs = useDialogs();
  const { data: comments = [], refetch: refetchComments } = useComments(event.id);
  const { data: attendance = [], refetch: refetchAttendance } = useAttendance(event.id);
  const requiredItems = summarizeRequiredItems(event.required_items, keyHolders, attendance, user.id);
  const { data: matches = [] } = useEventMatches(event.id);
  const { data: allItems = [] } = useBringItems(event?.id);

  const { refetch: refetchEvent } = useEvent(event.id);

  const refetch = () => {
    refetchEvent();
    refetchComments();
    refetchAttendance();
  };

  const changeAttendance = ({
    user,
    event,
    newState,
  }: {
    user: User;
    event: EventsUserView;
    newState: EventAttendance;
  }) => {
    updateAttendance.mutate(
      { user, event, newState },
      {
        onError: (error) => {
          // Trial rules already get their own message from the mutation.
          if (!trialAttendanceError(error))
            toast.error(userErrorMessage(error, 'events.information.attendanceUpdateError'));
        },
      }
    );
  };

  const lang = i18n.resolvedLanguage;
  const start = new Date(event.startingDateTime);
  const end = event.endDateTime ? new Date(event.endDateTime) : null;
  const when = eventDateTimeLabels(start, end, lang, t);
  const isFull = maxAttendeesExceeded(event, attendance);
  // Event of a subgroup the user is no member of: view only (RLS enforces it too).
  const readOnly = !isMemberOfEventGroup(event);

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('events.information.title')}
        primaryAction={isWide ? null : 'back'}
        navigateBackPath="/training"
        user={user}
        actions={
          <>
            <ShareButton title={event.title} />
            {!readOnly && (
              <Has perm={['event.delete', 'event.edit', 'event.transform', 'event.cancel']} any>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="ghost" size={'icon-lg'}>
                        <EllipsisVertical />
                      </Button>
                    }
                  />
                  <DropdownMenuContent className={'w-full'}>
                    <Has perm={'event.edit'}>
                      <DropdownMenuItem
                        className={'text-base'}
                        onClick={async () => {
                          const result = await dialogs.open(EditEventOptionsDialog);
                          if (result) {
                            await dialogs.open(CreateOrUpdateEventDialog, {
                              event: {
                                ...event,
                                items_enabled: false,
                                group: event.group?.id ?? null,
                                reminder_before: null,
                                reminder_sent_at: null,
                              } as unknown as EventTable,
                              eventGroup: event.group,
                              option: result,
                              items: allItems,
                            });
                          }
                        }}
                      >
                        <Pencil />
                        {t('events.editEvent')}
                      </DropdownMenuItem>
                    </Has>

                    <Has perm={'event.transform'}>
                      <DropdownMenuItem disabled className={'text-base'}>
                        <Pencil />
                        {t('events.transformEventSeries')}
                      </DropdownMenuItem>
                    </Has>

                    <Has perm={'event.cancel'}>
                      <DropdownMenuItem
                        className={'text-base'}
                        onClick={async () => {
                          const result = await dialogs.confirm(
                            event.isCancelled
                              ? t('events.information.reinstateTrainingTitle')
                              : t('events.information.cancelTrainingTitle'),
                            {
                              title: event.isCancelled
                                ? t('events.information.reinstateTrainingTitle')
                                : t('events.information.cancelTrainingTitle'),
                              message: event.isCancelled
                                ? t('events.information.reinstateTrainingMessage')
                                : t('events.information.cancelTrainingMessage'),
                            }
                          );
                          if (result)
                            cancelTrainingMutation.mutate(
                              { event, isCancelled: !event.isCancelled },
                              {
                                onError: (error) => {
                                  captureException(error);
                                  toast.error(userErrorMessage(error, 'errors.mutation'));
                                },
                              }
                            );
                        }}
                      >
                        {event.isCancelled ? <CircleCheck /> : <Ban />}
                        {event.isCancelled
                          ? t('events.information.reinstateAction')
                          : t('events.information.cancelAction')}
                      </DropdownMenuItem>
                    </Has>

                    <Has perm={'event.delete'}>
                      <DropdownMenuItem
                        variant="destructive"
                        className={'text-base'}
                        onClick={async () => {
                          const result = await dialogs.open(DeleteEventDialog);
                          if (result)
                            deleteTrainingMutation.mutate(
                              { event, type: result, currentUser: user },
                              {
                                onSuccess: () => {
                                  navigate('/training/list', { replace: true });
                                },
                                onError: (error) => {
                                  captureException(error);
                                  toast.error(userErrorMessage(error, 'errors.mutation'));
                                },
                              }
                            );
                        }}
                      >
                        <Trash2 />
                        {t('common.delete')}
                      </DropdownMenuItem>
                    </Has>
                  </DropdownMenuContent>
                </DropdownMenu>
              </Has>
            )}
          </>
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className={cn('mx-auto w-full p-4 space-y-4', !isWide && 'max-w-2xl')}>
            <Card
              className="border-t-4 border-t-[color:var(--group-color)]"
              style={{ '--group-color': event.group?.color ?? 'var(--primary)' } as React.CSSProperties}
            >
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col items-start gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="font-medium border-[color:var(--group-color)] bg-[color:var(--group-color)]/5 text-[color:var(--group-color)]"
                    >
                      {event.group?.name || t('events.information.general')}
                    </Badge>
                    {event.isCancelled && (
                      <Badge variant="error">
                        <Ban />
                        {t('events.information.cancelledBadge')}
                      </Badge>
                    )}
                    {isFull && !event.isCancelled && <Badge variant="warning">{t('events.information.full')}</Badge>}
                  </div>
                  <CardTitle className="text-xl sm:text-2xl font-semibold leading-tight break-words">
                    {event.title}
                  </CardTitle>
                </div>

                <div className="flex flex-col gap-3">
                  {/* Columns sized by their content, so a long time range isn't cut while the date has room to spare. */}
                  <div className="flex gap-3">
                    <div className="min-w-0 flex-auto">
                      <InfoRow tinted icon={CalendarDays} title={when.date} subtitle={when.weekday} />
                    </div>
                    <div className="min-w-0 flex-auto">
                      <InfoRow tinted icon={Clock} title={when.time} subtitle={when.duration} />
                    </div>
                  </div>

                  {event.place && (
                    <a
                      href={routeUrl(event.place, selectedEventPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t('events.detailsTab.planRouteTo', {
                        place: selectedEventPlace?.name || event.place,
                      })}
                      className="rounded-lg outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/50 active:opacity-70"
                    >
                      <InfoRow
                        tinted
                        icon={MapPin}
                        title={selectedEventPlace?.name || event.place}
                        subtitle={selectedEventPlace?.description}
                        action={<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                      />
                    </a>
                  )}

                  {requiredItems && <RequiredItems event={event} summary={requiredItems} />}

                  {selectedEventPlace && (
                    <EventWeatherData
                      place={selectedEventPlace}
                      date={formatSafeDateFromDatabase(event?.startingDateTime)}
                    />
                  )}
                </div>

                {event.isCancelled && (
                  <Alert variant={'error'}>
                    <InfoIcon />
                    <AlertTitle>
                      <Trans i18nKey="events.information.eventCancelled" components={{ strong: <strong /> }} />
                    </AlertTitle>
                  </Alert>
                )}
                {readOnly && (
                  <Alert variant="info">
                    <InfoIcon />
                    <AlertTitle>{t('events.information.viewOnlyTitle', { group: event.group?.name ?? '' })}</AlertTitle>
                    <AlertDescription>{t('events.information.viewOnlyDescription')}</AlertDescription>
                    {event.group && (
                      <AlertAction>
                        <Button variant="outline" onClick={() => navigate(`/groups/${event.group!.id}`)}>
                          {t('events.information.viewOnlyGroup')}
                        </Button>
                      </AlertAction>
                    )}
                  </Alert>
                )}
              </CardContent>
            </Card>

            {readOnly && !eventInThePast(event) && (
              <Has perm={'event.signup.trainer'}>
                <CoachAttendanceState event={event} />
              </Has>
            )}

            {readOnly ? (
              <Card>
                <CardContent>
                  <AttendanceSummary event={event} attendance={attendance} showAnswerWindow={false} />
                </CardContent>
              </Card>
            ) : (
              <EventInformationAttendanceState event={event} />
            )}

            {!readOnly && event.constellations_enabled && (
              <Has perm={'event.create.constellations'}>
                <Button
                  className={'w-full'}
                  onClick={async () => {
                    dialogs.open(ConstellationCreationDialog, {
                      users: attendance.filter((x) => x.state === 'Attending').map((x) => x.user),
                      event,
                    });
                  }}
                >
                  <Volleyball />
                  {t('events.information.createConstellations')}
                </Button>
              </Has>
            )}

            <Tabs defaultValue={'information'} className="w-full mt-3">
              <TabsList className="flex !h-12 w-full justify-start gap-1 overflow-x-auto overscroll-y-none rounded-xl p-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                <TabsTrigger value="information" className="h-10 flex-none grow px-3 font-semibold">
                  {t('events.information.tabInformation')}
                </TabsTrigger>
                <TabsTrigger value="attendance" className="h-10 flex-none grow px-3 font-semibold">
                  {t('events.information.tabAttendance')}
                  <span className="font-normal tabular-nums text-muted-foreground">
                    {
                      attendance.filter((x) =>
                        ['Attending', 'AttendingAsTrainer', 'AttendingAsTrial'].includes(x.state)
                      ).length
                    }
                  </span>
                </TabsTrigger>
                {allItems.length > 0 && (
                  <TabsTrigger value="bring-items" className="h-10 flex-none grow px-3 font-semibold">
                    {t('events.bringItems.tab')}
                    <span className="font-normal tabular-nums text-muted-foreground">{allItems.length}</span>
                  </TabsTrigger>
                )}
                <TabsTrigger value="comments" className="h-10 flex-none grow px-3 font-semibold">
                  {t('events.information.tabComments')}
                  <span className="font-normal tabular-nums text-muted-foreground">
                    {comments.reduce((a, c) => a + c.replies.length + 1, 0)}
                  </span>
                </TabsTrigger>
                <Has feat={'games'}>
                  <TabsTrigger value="matches" className="h-10 flex-none grow px-3 font-semibold">
                    {t('events.information.tabMatches')}
                    <span className="font-normal tabular-nums text-muted-foreground">{matches.length}</span>
                  </TabsTrigger>
                </Has>
              </TabsList>
              <div className="pt-1">
                <EventDetailsTab event={event} selectedEventPlace={selectedEventPlace} />
                <AttendanceTab
                  event={event}
                  attendance={attendance}
                  changeAttendance={changeAttendance}
                  readOnly={readOnly}
                />
                <CommentsTab event={event} user={user} comments={comments} readOnly={readOnly} />
                <MatchesTab matches={matches} event={event} readOnly={readOnly} />
                {allItems.length > 0 && <BringItemsTab eventId={event.id} />}
              </div>
            </Tabs>

            <Has perm={'supabase.admin'}>
              <Card className="pt-0">
                <CardHeader className="border-b !py-2">
                  <div className="flex justify-between items-center !p-0">
                    <CardTitle className="text-lg flex items-center">
                      {t('events.information.adminInformation')}
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="text-sm space-y-2 text-foreground/90">
                  <div>
                    <h4 className="font-semibold text-foreground">Key</h4>
                    <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">{event.key}</p>
                  </div>

                  <Separator />
                </CardContent>
              </Card>
            </Has>
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export const EventInformationSkeleton = () => {
  const isWide = useIsWide();
  return (
    <div className="flex flex-col h-full w-full bg-background text-foreground overscroll-none min-h-0">
      <div className="shrink-0 bg-background relative z-10">
        <AppBar className="!border-b !shadow-sm" title={''} primaryAction={isWide ? null : 'back'} user={null as any} />
      </div>

      <main className="flex-1 relative flex flex-col min-h-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto overscroll-none w-full relative min-h-0">
          <div
            className={cn(
              'mx-auto w-full p-4 space-y-4 pb-[calc(2rem+env(safe-area-inset-bottom))]',
              !isWide && 'max-w-2xl'
            )}
          >
            <Card className="border-t-4 border-t-muted">
              <CardHeader className="pb-4">
                <div className="space-y-3">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-7 w-3/4" />
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3">
                    <Skeleton className="h-5 w-5 rounded-full shrink-0" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Skeleton className="h-5 w-5 rounded-full shrink-0" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Skeleton className="h-5 w-5 rounded-full shrink-0" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-y-4 pt-2">
                  <Skeleton className="h-4 w-32" />
                  <div className="flex gap-2">
                    <Skeleton className="h-10 flex-1 rounded-md" />
                    <Skeleton className="h-10 flex-1 rounded-md" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="w-full mt-6 space-y-4">
              <div className="flex w-full gap-2 h-12 p-1 bg-muted/50 rounded-md">
                <Skeleton className="h-full w-1/3 rounded-sm" />
                <Skeleton className="h-full w-1/3 rounded-sm" />
                <Skeleton className="h-full w-1/3 rounded-sm" />
              </div>

              <Card className="pt-0">
                <CardHeader className="border-b !py-4">
                  <Skeleton className="h-5 w-32" />
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-4 w-4/6" />
                  </div>

                  <Skeleton className="h-[1px] w-full my-4" />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-4 rounded-full" />
                      <div className="space-y-1">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-4 w-24" />
                      </div>
                    </div>
                  </div>

                  <Skeleton className="h-[1px] w-full my-4" />

                  <div className="space-y-3">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-48 w-full rounded-lg" />
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export const EventInformationError = () => {
  const { t } = useTranslation();
  const isWide = useIsWide();
  const { user } = useGrants();
  const navigate = useNavigate();

  return (
    <div className="flex flex-col h-full w-full bg-background text-foreground overscroll-none min-h-0">
      <div className="shrink-0 bg-background relative z-10">
        <AppBar
          className="!border-b !shadow-sm"
          title={t('events.information.errorTitle')}
          primaryAction={isWide ? null : 'back'}
          user={user}
        />
      </div>

      <main className="flex-1 relative flex flex-col min-h-0 overflow-hidden">
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CircleAlert />
            </EmptyMedia>
            <EmptyTitle>{t('events.information.notLoaded')}</EmptyTitle>
            <EmptyDescription>{t('events.information.notLoadedDescription')}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={() => navigate('/training/list')}>
              {t('events.information.backToOverview')}
            </Button>
          </EmptyContent>
        </Empty>
      </main>
    </div>
  );
};

export default EventInformation;
