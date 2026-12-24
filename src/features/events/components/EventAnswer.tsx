import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { answerDeadlineExpired, answersLocked, eventInThePast, EventsUserView } from '@/types/supabaseTypes';
import { Ban, Check, Hourglass, Megaphone, UserCheck, UserX, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isUnanswered } from '../eventStatus';

type EventAnswerProps = {
  event: EventsUserView;
  /** Event of a group the user is no member of: there is no answer to show or give. */
  readOnly: boolean;
  attendanceUpdating: boolean;
  attendEvent: () => void;
  declineEvent: () => void;
};

/** The answer on the right of an event in a list or table: cancelled, ✕ / ✓ while unanswered, or the given answer. */
export const EventAnswer = ({ event, readOnly, attendanceUpdating, attendEvent, declineEvent }: EventAnswerProps) => {
  const { t } = useTranslation();
  if (event.isCancelled) {
    return (
      <Badge variant="destructive">
        <Ban />
        {t('events.item.cancelled')}
      </Badge>
    );
  }
  if (readOnly) return null;
  if (eventInThePast(event)) return <PastAnswer state={event.user_state} />;
  if (!isUnanswered(event)) return <AnswerStatus state={event.user_state} />;
  return (
    <AttendanceButtons
      event={event}
      attendanceUpdating={attendanceUpdating}
      attendEvent={attendEvent}
      declineEvent={declineEvent}
    />
  );
};

/** ✕ / ✓ for an event without an answer yet. */
const AttendanceButtons = ({
  event,
  attendEvent,
  declineEvent,
  attendanceUpdating,
}: Omit<EventAnswerProps, 'readOnly'>) => {
  const { t } = useTranslation();
  const cannotDecline = answersLocked(event);
  const cannotAttend = cannotDecline || answerDeadlineExpired(event);

  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        size="icon-lg"
        className="size-10"
        aria-label={t('events.item.declineAria')}
        disabled={cannotDecline}
        onClick={(clickEvent) => {
          declineEvent();
          clickEvent.stopPropagation();
        }}
      >
        {attendanceUpdating ? <Spinner /> : <X className="size-5" />}
      </Button>
      <Button
        variant="outline"
        size="icon-lg"
        className="size-10"
        aria-label={t('events.item.attendAria')}
        disabled={cannotAttend}
        onClick={(clickEvent) => {
          attendEvent();
          clickEvent.stopPropagation();
        }}
      >
        {attendanceUpdating ? <Spinner /> : <Check className="size-5" />}
      </Button>
    </div>
  );
};

/** The answer of an upcoming event as a pill; the buttons appear only while there is no answer yet. */
const AnswerStatus = ({ state }: { state: EventsUserView['user_state'] }) => {
  const { t } = useTranslation();
  switch (state) {
    case 'Attending':
    case 'AttendingAsTrial':
      return (
        <Badge variant="success">
          <Check />
          {t('events.item.attending')}
        </Badge>
      );
    case 'AttendingAsTrainer':
      return (
        <Badge variant="success">
          <Megaphone />
          {t('events.item.trainer')}
        </Badge>
      );
    case 'Declined':
      return (
        <Badge variant="destructive">
          <X />
          {t('events.item.notAttending')}
        </Badge>
      );
    case 'Waiting':
    case 'WaitingAsTrial':
    case 'RequestedAttendance':
      return (
        <Badge variant="info">
          <Hourglass />
          {t('events.item.waiting')}
        </Badge>
      );
    default:
      return null;
  }
};

/** After an event it is only a record: show the answer as text instead of buttons. */
const PastAnswer = ({ state }: { state: EventsUserView['user_state'] }) => {
  const { t } = useTranslation();
  if (state === 'Attending' || state === 'AttendingAsTrainer') {
    return (
      <Badge variant="success">
        <UserCheck />
        {t('events.item.attended')}
      </Badge>
    );
  }
  if (state === 'Declined') {
    return (
      <Badge variant="destructive">
        <UserX />
        {t('events.item.declined')}
      </Badge>
    );
  }
  return null;
};
