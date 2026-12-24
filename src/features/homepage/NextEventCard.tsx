import { groupSideBar } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import {
  answerDeadlineExpired,
  answerNotOpenYet,
  eventHasStarted,
  type EventsUserView,
  isAttending,
  isWaiting,
} from '@/types/supabaseTypes';
import { differenceInCalendarDays, format } from 'date-fns';
import { CalendarClock, Check, Clock, Hourglass, MapPin, Megaphone, Users, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isUnanswered, needsAnswer } from '../events/eventStatus';
import { placeName } from '../events/place';
import { attendingState } from './homeEvents';

type NextEventCardProps = {
  event: EventsUserView;
  now: Date;
  /** My answer is being saved. */
  pending: boolean;
  onOpen: () => void;
  onAnswer: (state: EventAttendance) => void;
};

/** The big card on top of the home page: when and where, who comes, and my answer. */
export const NextEventCard = ({ event, now, pending, onOpen, onAnswer }: NextEventCardProps) => {
  const { t } = useTranslation();
  const groupColor = groupSideBar(event.group?.color);
  return (
    <section
      className={cn('flex flex-col gap-3 rounded-xl border bg-card p-4', groupColor.className)}
      style={groupColor.style}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('home.nextEvent')}
        </span>
        <DaysUntilBadge days={differenceInCalendarDays(event.startingDateTime, now)} />
      </div>
      <WhenAndWhere event={event} onOpen={onOpen} />
      <EventBadges event={event} />
      <MyAnswer event={event} pending={pending} onAnswer={onAnswer} />
    </section>
  );
};

/** "today", "tomorrow", "in 3 days"; an event that is still running counts as today. */
const DaysUntilBadge = ({ days }: { days: number }) => {
  const { i18n } = useTranslation();
  const relative = new Intl.RelativeTimeFormat(i18n.resolvedLanguage, { numeric: 'auto' });
  return (
    <Badge variant={days <= 0 ? 'warning' : 'secondary'}>
      <span className="inline-block first-letter:uppercase">{relative.format(Math.max(days, 0), 'day')}</span>
    </Badge>
  );
};

const WhenAndWhere = ({ event, onOpen }: { event: EventsUserView; onOpen: () => void }) => {
  const { i18n } = useTranslation();
  const start = new Date(event.startingDateTime);
  const end = new Date(event.endDateTime);
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: 'long', day: 'numeric', month: 'long' });
  const time = new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: 'short' });
  const place = placeName(event.place);
  return (
    <button type="button" onClick={onOpen} className="flex flex-col gap-2 text-left">
      <span className="text-lg font-semibold leading-tight">{event.title}</span>
      <span className="flex flex-col gap-1 text-sm text-muted-foreground">
        <IconLine icon={<CalendarClock className="size-4 shrink-0" />}>{date.format(start)}</IconLine>
        <IconLine icon={<Clock className="size-4 shrink-0" />}>
          {`${time.format(start)} – ${time.format(end)}`}
        </IconLine>
        {place && (
          <IconLine icon={<MapPin className="size-4 shrink-0" />}>
            <span className="truncate">{place}</span>
          </IconLine>
        )}
      </span>
    </button>
  );
};

const IconLine = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <span className="flex items-center gap-2">
    {icon}
    {children}
  </span>
);

/** Group, number of people attending, and whether (or from when) an answer is needed. */
const EventBadges = ({ event }: { event: EventsUserView }) => {
  const { t } = useTranslation();
  const count = event.attending_count ?? 0;
  const opensLater = isUnanswered(event) && answerNotOpenYet(event);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {event.group && (
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: visibleColor(event.group.color) }} />
          {event.group.name}
        </span>
      )}
      <Badge variant="secondary">
        <Users />
        {event.maxAttendees ? t('events.item.attendingOfMax', { count, max: event.maxAttendees }) : count}
      </Badge>
      {needsAnswer(event) && <Badge variant="warning">{t('events.item.answerNeeded')}</Badge>}
      {opensLater && (
        <Badge variant="outline">
          <Clock />
          {t('events.item.opensOn', { date: format(event.answerStart!, 'dd.MM. HH:mm') })}
        </Badge>
      )}
    </div>
  );
};

/** Trainers and people waiting only see their state; everyone else gets the two answer buttons. */
const MyAnswer = ({ event, pending, onAnswer }: Pick<NextEventCardProps, 'event' | 'pending' | 'onAnswer'>) => {
  const { t } = useTranslation();
  if (event.user_state === 'AttendingAsTrainer') {
    return (
      <Badge variant="success" className="self-start">
        <Megaphone />
        {t('events.item.trainer')}
      </Badge>
    );
  }
  if (isWaiting(event.user_state) || event.user_state === 'RequestedAttendance') {
    return (
      <Badge variant="info" className="self-start">
        <Hourglass />
        {t('events.item.waiting')}
      </Badge>
    );
  }

  const attending = isAttending(event.user_state);
  const declined = event.user_state === 'Declined';
  const locked = eventHasStarted(event) || answerNotOpenYet(event);
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        variant={declined ? 'ghost' : 'outline'}
        className={cn(declined && 'bg-error text-error-foreground')}
        aria-pressed={declined}
        disabled={locked || pending}
        onClick={() => onAnswer('Declined')}
      >
        {pending ? <Spinner /> : <X />}
        {t('home.decline')}
      </Button>
      <Button
        // Only filled once you attend: the primary colour (green in Karlsruhe) would read as "attending".
        variant={attending ? 'ghost' : 'outline'}
        className={cn(attending && 'bg-success text-success-foreground')}
        aria-pressed={attending}
        disabled={locked || answerDeadlineExpired(event) || pending}
        onClick={() => onAnswer(attendingState(event))}
      >
        {pending ? <Spinner /> : <Check />}
        {t('home.attend')}
      </Button>
    </div>
  );
};
