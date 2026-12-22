import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useGrants } from '@/features/auth/GrantsContext';
import { Has } from '@/hooks/useGrants';
import { useAttendance } from '@/tanstack/events';
import {
  answerDeadlineExpired,
  answersLocked,
  eventInThePast,
  EventsUserView,
  FullAttendance,
  isWaiting,
  maxAttendeesExceeded,
} from '@/types/supabaseTypes';
import { isBefore } from 'date-fns';
import { CheckCircle2, Hourglass, InfoIcon, Megaphone, Send, SquareArrowRightExit, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AnswerButton } from './AnswerButton';
import { AttendanceSummary } from './AttendanceSummary';
import { useSetAnswer } from './useSetAnswer';

type Answer = ReturnType<typeof useSetAnswer>;

/** The user's own answer to the event, with the buttons to change it and a summary of who comes. */
export const AnswerCard = ({ event }: { event: EventsUserView }) => {
  const { t } = useTranslation();
  const { data: attendance = [] } = useAttendance(event.id);
  const answer = useSetAnswer(event);
  const isOver = eventInThePast(event);

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">{t('events.information.yourAttendance')}</p>
          {/* While answering is possible, the chosen answer shows as a chip in place of its button. */}
          {isOver && <FinalAnswer state={event.user_state} />}
        </div>

        {isWaiting(event.user_state) && <WaitingListPlace event={event} attendance={attendance} answer={answer} />}

        {!isOver && (
          <>
            <Has perm={'event.signup'}>
              <div className="flex gap-2">
                <AttendButton event={event} attendance={attendance} answer={answer} />
                <DeclineButton event={event} answer={answer} />
              </div>
            </Has>
            <Has perm={'event.signup.trainer'}>
              <TrainerButton event={event} answer={answer} />
            </Has>
          </>
        )}

        <div className="border-t pt-3">
          <AttendanceSummary event={event} attendance={attendance} showAnswerWindow={!isOver} />
        </div>
      </CardContent>
    </Card>
  );
};

/** The answer as it was when the event ended. */
const FinalAnswer = ({ state }: { state: EventsUserView['user_state'] }) => {
  const { t } = useTranslation();
  switch (state) {
    case 'Attending':
      return <Badge variant="success">{t('events.information.statusAttending')}</Badge>;
    case 'AttendingAsTrainer':
      return <Badge variant="success">{t('events.information.statusTrainer')}</Badge>;
    case 'AttendingAsTrial':
      return <Badge variant="success">{t('events.information.statusTrial')}</Badge>;
    case 'Declined':
      return <Badge variant="error">{t('events.information.statusDeclined')}</Badge>;
    case 'Waiting':
    case 'WaitingAsTrial':
      return <Badge variant="info">{t('events.information.statusWaiting')}</Badge>;
    case 'RequestedAttendance':
      return <Badge variant="info">{t('events.information.statusRequested')}</Badge>;
    default:
      return <Badge variant="outline">{t('events.information.statusNone')}</Badge>;
  }
};

/** "You are number 2 of 5 on the waiting list", with a button to leave it. */
const WaitingListPlace = ({
  event,
  attendance,
  answer,
}: {
  event: EventsUserView;
  attendance: FullAttendance[];
  answer: Answer;
}) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  // Trial members wait in a list of their own.
  const waitingList = attendance
    .filter((entry) => entry.state === event.user_state)
    .sort((a, b) => (isBefore(a.lastUpdate, b.lastUpdate) ? -1 : 1));

  return (
    <Alert variant="info">
      <InfoIcon />
      <AlertTitle>{t('events.information.waitingList')}</AlertTitle>
      <AlertDescription>
        {t('events.information.waitingListAccepted', {
          place: waitingList.findIndex((entry) => entry.user.id === user.id) + 1,
          waitingListLength: waitingList.length,
        })}
      </AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          aria-label={t('events.information.leaveWaitingList')}
          disabled={answer.isSaving}
          onClick={() => answer.setAnswer('Declined')}
        >
          {answer.savingState === 'Declined' ? <Spinner /> : <SquareArrowRightExit />}
        </Button>
      </AlertAction>
    </Alert>
  );
};

/** Saying yes: directly, by asking for it after the deadline, or through the waiting list when the event is full. */
const AttendButton = ({
  event,
  attendance,
  answer,
}: {
  event: EventsUserView;
  attendance: FullAttendance[];
  answer: Answer;
}) => {
  const { t } = useTranslation();
  const disabled = answer.isSaving || answersLocked(event);
  // Someone who already attends keeps the attend chip; waiting list and request are for everyone else.
  const attendsAlready = event.user_state === 'Attending' || event.user_state === 'AttendingAsTrial';

  if (!attendsAlready && answerDeadlineExpired(event)) {
    return (
      <AnswerButton
        icon={Send}
        label={t('events.information.requestAttendance')}
        chosenLabel={t('events.information.statusRequested')}
        chosenVariant="info"
        isChosen={event.user_state === 'RequestedAttendance'}
        isSaving={answer.savingState === 'RequestedAttendance'}
        disabled={disabled}
        onClick={() => answer.setAnswer('RequestedAttendance')}
        className="flex-1"
      />
    );
  }

  if (!attendsAlready && maxAttendeesExceeded(event, attendance)) {
    return (
      <AnswerButton
        icon={Hourglass}
        label={t('events.information.waitingList')}
        chosenLabel={t('events.information.waitingList')}
        chosenVariant="info"
        isChosen={isWaiting(event.user_state)}
        isSaving={answer.savingState === 'Waiting'}
        disabled={disabled}
        onClick={() => answer.setAnswer('Waiting')}
        className="flex-1"
      />
    );
  }

  return (
    <AnswerButton
      icon={CheckCircle2}
      label={t('events.information.attend')}
      chosenLabel={t('events.information.statusAttending')}
      chosenVariant="success"
      isChosen={attendsAlready}
      isSaving={answer.savingState === 'Attending'}
      disabled={disabled}
      onClick={() => answer.setAnswer('Attending')}
      className="flex-1"
    />
  );
};

const DeclineButton = ({ event, answer }: { event: EventsUserView; answer: Answer }) => {
  const { t } = useTranslation();
  return (
    <AnswerButton
      icon={XCircle}
      label={t('events.information.decline')}
      chosenLabel={t('events.information.statusDeclined')}
      chosenVariant="error"
      isChosen={event.user_state === 'Declined'}
      // Leaving the waiting list also declines, but shows its spinner on its own button.
      isSaving={answer.savingState === 'Declined' && !isWaiting(event.user_state)}
      disabled={answer.isSaving || answersLocked(event)}
      onClick={() => answer.setAnswer('Declined')}
      className="flex-1"
    />
  );
};

const TrainerButton = ({ event, answer, className }: { event: EventsUserView; answer: Answer; className?: string }) => {
  const { t } = useTranslation();
  return (
    <AnswerButton
      icon={Megaphone}
      label={t('events.information.attendAsTrainer')}
      chosenLabel={t('events.information.statusTrainer')}
      chosenVariant="success"
      isChosen={event.user_state === 'AttendingAsTrainer'}
      isSaving={answer.savingState === 'AttendingAsTrainer'}
      disabled={answer.isSaving || answersLocked(event)}
      onClick={() => answer.setAnswer('AttendingAsTrainer')}
      className={className}
    />
  );
};

/**
 * For a coach who is no member of the event's group (sees it through the parent group): they take the training
 * as trainer here, or withdraw. The database allows only these answers for them.
 */
export const CoachAnswerCard = ({ event }: { event: EventsUserView }) => {
  const { t } = useTranslation();
  const answer = useSetAnswer(event);

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">{t('coaching.eventCardTitle')}</p>
          <p className="text-xs text-muted-foreground">{t('coaching.eventCardHint')}</p>
        </div>
        <div className="flex gap-2">
          <TrainerButton event={event} answer={answer} className="flex-1" />
          {event.user_state === 'AttendingAsTrainer' && <DeclineButton event={event} answer={answer} />}
        </div>
      </CardContent>
    </Card>
  );
};
