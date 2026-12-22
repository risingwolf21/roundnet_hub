import { ListSectionHeader } from '@/components/list/ListParts';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { TabsContent } from '@/components/ui/tabs';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { EventsUserView, FullAttendance, isAttending, isWaiting } from '@/types/supabaseTypes';
import { getInitials } from '@/utils';
import { isBefore } from 'date-fns';
import { Check, ChevronDown, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSetAnswer } from '../useSetAnswer';

type SetAnswer = ReturnType<typeof useSetAnswer>['setAnswer'];

/** Everyone who answered, grouped by answer. Who manages attendees can accept or decline people here. */
const AttendanceTab = ({
  event,
  attendance,
  readOnly = false,
}: {
  event: EventsUserView;
  attendance: FullAttendance[];
  readOnly?: boolean;
}) => {
  const { t } = useTranslation();
  // Kept here and not in the rows: an accepted person's row moves to another section, and with it would go the
  // error message if saving fails.
  const { setAnswer } = useSetAnswer(event);

  const attending = attendance.filter((entry) => isAttending(entry.state)).sort(byLastUpdate);
  const waiting = attendance.filter((entry) => isWaiting(entry.state)).sort(byLastUpdate);
  const requested = attendance.filter((entry) => entry.state === 'RequestedAttendance').sort(byLastUpdate);
  const declined = attendance.filter((entry) => entry.state === 'Declined');

  return (
    <TabsContent value="attendance" className="m-0">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2">
            <StatTile
              value={attending.length}
              label={t('events.attendanceTab.statIn')}
              className="bg-success/10 text-success"
            />
            <StatTile
              value={waiting.length + requested.length}
              label={t('events.attendanceTab.statWaiting')}
              className="bg-info/10 text-info"
            />
            <StatTile
              value={declined.length}
              label={t('events.attendanceTab.statOut')}
              className="bg-muted text-muted-foreground"
            />
          </div>

          <AttendingSection event={event} attending={attending} />
          {waiting.length > 0 && <WaitingSection waiting={waiting} setAnswer={setAnswer} readOnly={readOnly} />}
          {requested.length > 0 && <RequestedSection requested={requested} setAnswer={setAnswer} readOnly={readOnly} />}
          {declined.length > 0 && <DeclinedSection declined={declined} />}
        </CardContent>
      </Card>
    </TabsContent>
  );
};

const byLastUpdate = (a: FullAttendance, b: FullAttendance) => (isBefore(a.lastUpdate, b.lastUpdate) ? -1 : 1);

const AttendingSection = ({ event, attending }: { event: EventsUserView; attending: FullAttendance[] }) => {
  const { t } = useTranslation();
  // Trainers and trial members don't take one of the event's places.
  const placesTaken = attending.filter((entry) => entry.state === 'Attending').length;

  const roleBadge = (state: EventAttendance) => {
    if (state === 'AttendingAsTrainer') return <Badge variant="info">{t('events.attendanceTab.trainer')}</Badge>;
    if (state === 'AttendingAsTrial') return <Badge variant="warning">{t('events.attendanceTab.trial')}</Badge>;
    return null;
  };

  return (
    <section className="flex flex-col gap-1 border-t pt-3">
      <div className="flex items-center justify-between gap-2">
        <ListSectionHeader className="px-0 pt-0" title={t('events.attendanceTab.attending')} count={attending.length} />
        {!!event.maxAttendees && event.maxAttendees > 0 && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {t('events.information.spotsTaken', { count: placesTaken, max: event.maxAttendees })}
          </span>
        )}
      </div>
      {attending.length === 0 && (
        <p className="py-2 text-sm text-muted-foreground">{t('events.attendanceTab.noAttendances')}</p>
      )}
      {attending.map((entry) => (
        <AttendeeRow key={entry.user.id} attendance={entry} action={roleBadge(entry.state)} />
      ))}
    </section>
  );
};

const WaitingSection = ({
  waiting,
  setAnswer,
  readOnly,
}: {
  waiting: FullAttendance[];
  setAnswer: SetAnswer;
  readOnly: boolean;
}) => {
  const { t, i18n } = useTranslation();
  const sinceFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  /** "Place 2, since Mon 18:00", plus "trial" for trial members. */
  const placeInLine = (entry: FullAttendance, index: number) => {
    const place = t('events.attendanceTab.waitingPlace', {
      place: index + 1,
      since: sinceFormat.format(new Date(entry.lastUpdate)),
    });
    return entry.state === 'WaitingAsTrial' ? `${place} · ${t('events.attendanceTab.trial')}` : place;
  };

  return (
    <section className="flex flex-col gap-1 border-t pt-3">
      <ListSectionHeader className="px-0 pt-0" title={t('events.attendanceTab.waiting')} count={waiting.length} />
      {waiting.map((entry, index) => (
        <AttendeeRow
          key={entry.user.id}
          attendance={entry}
          muted
          subtitle={placeInLine(entry, index)}
          action={!readOnly && <ManageButtons user={entry.user} setAnswer={setAnswer} />}
        />
      ))}
    </section>
  );
};

const RequestedSection = ({
  requested,
  setAnswer,
  readOnly,
}: {
  requested: FullAttendance[];
  setAnswer: SetAnswer;
  readOnly: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-1 border-t pt-3">
      <ListSectionHeader className="px-0 pt-0" title={t('events.attendanceTab.requested')} count={requested.length} />
      {requested.map((entry) => (
        <AttendeeRow
          key={entry.user.id}
          attendance={entry}
          muted
          subtitle={t('events.attendanceTab.requestedHint')}
          action={!readOnly && <ManageButtons user={entry.user} setAnswer={setAnswer} withDecline />}
        />
      ))}
    </section>
  );
};

/** Folded away: rarely of interest. */
const DeclinedSection = ({ declined }: { declined: FullAttendance[] }) => {
  const { t } = useTranslation();
  return (
    <Collapsible className="border-t pt-1">
      <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between text-left">
        <ListSectionHeader className="px-0 pt-0" title={t('events.attendanceTab.declined')} count={declined.length} />
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-1">
        {declined.map((entry) => (
          <AttendeeRow key={entry.user.id} attendance={entry} muted />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
};

/** ✓ (and ✕ for requests) for people who manage the event's attendees. */
const ManageButtons = ({
  user,
  setAnswer,
  withDecline = false,
}: {
  user: User;
  setAnswer: SetAnswer;
  withDecline?: boolean;
}) => {
  const { t } = useTranslation();

  return (
    <Has perm={'event.manage.attendees'}>
      {withDecline && (
        <Button
          variant="outline"
          size="icon-lg"
          aria-label={t('events.attendanceTab.decline', { name: user.name })}
          onClick={() => setAnswer('Declined', user)}
        >
          <X />
        </Button>
      )}
      <Button
        variant="outline"
        size="icon-lg"
        className="border-success text-success"
        aria-label={t('events.attendanceTab.accept', { name: user.name })}
        onClick={() => setAnswer('Attending', user)}
      >
        <Check />
      </Button>
    </Has>
  );
};

const AttendeeRow = ({
  attendance,
  subtitle,
  muted,
  action,
}: {
  attendance: FullAttendance;
  subtitle?: string;
  muted?: boolean;
  action?: React.ReactNode;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { user: currentUser } = useGrants();
  const { user } = attendance;
  const name = user.id === currentUser?.id ? t('events.attendanceTab.you', { name: user.name }) : (user.name ?? '');

  return (
    <div className="flex min-h-12 items-center gap-3">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        onClick={() => dialogs.userProfile(user.id)}
      >
        <Avatar size="lg" className={cn(muted && 'opacity-70')}>
          <AvatarImage src={user.avatarUrl || ''} />
          <AvatarFallback className="bg-primary text-primary-foreground">
            {getInitials(user.name ?? 'User')}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className={cn('truncate text-sm font-medium', muted && 'text-muted-foreground')}>{name}</p>
          {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </button>
      {action && <div className="flex shrink-0 items-center gap-1.5">{action}</div>}
    </div>
  );
};

const StatTile = ({ value, label, className }: { value: number; label: string; className: string }) => (
  <div className={cn('rounded-lg px-1 py-2.5 text-center', className)}>
    <p className="text-xl font-bold tabular-nums">{value}</p>
    <p className="text-xs">{label}</p>
  </div>
);

export default AttendanceTab;
