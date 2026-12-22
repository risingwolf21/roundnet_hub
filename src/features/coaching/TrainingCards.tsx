import { ListSectionHeader, type SideBarTone } from '@/components/list/ListParts';
import { EventItem } from '@/features/events/components/EventItem';
import type { EventDay } from '@/features/events/eventDays';
import type { EventsUserView } from '@/types/supabaseTypes';
import { useTranslation } from 'react-i18next';
import { CoachLine, TakeTraining } from './TrainingParts';
import type { Coaching } from './useCoaching';

/** The trainings as cards under their day, for phones. */
export const TrainingCards = ({
  days,
  coaching,
  selectedEventId,
  onOpen,
}: {
  days: EventDay[];
  coaching: Coaching;
  selectedEventId: string | undefined;
  onOpen: (event: EventsUserView) => void;
}) =>
  days.map((day) => (
    <section key={day.key} className="flex w-full flex-col gap-2">
      <ListSectionHeader title={day.title} count={day.events.length} />
      {day.events.map((event) => (
        <EventItem
          key={event.id}
          event={event}
          readOnly
          selected={event.id === selectedEventId}
          attendanceUpdating={coaching.isSaving(event)}
          attendEvent={() => {}}
          declineEvent={() => {}}
          tone={trainingTone(event, coaching)}
          groupDetail={takenPlaces(event)}
          extra={
            <>
              <CoachLine event={event} coaching={coaching} />
              <PlayerHint event={event} />
            </>
          }
          // Without an action a cancelled event shows the list's "Abgesagt" badge.
          action={event.isCancelled ? undefined : <TakeTraining event={event} coaching={coaching} />}
          onClick={() => onOpen(event)}
        />
      ))}
    </section>
  ));

/** Tells me that I am signed up for the training as a player. */
const PlayerHint = ({ event }: { event: EventsUserView }) => {
  const { t } = useTranslation();
  const isPlayer = event.user_state === 'Attending' || event.user_state === 'AttendingAsTrial';
  if (event.isCancelled || !isPlayer) return null;
  return <span className="text-xs text-muted-foreground">{t('coaching.playerHint')}</span>;
};

const trainingTone = (event: EventsUserView, coaching: Coaching): SideBarTone => {
  if (event.isCancelled) return 'neutral';
  if (coaching.isMine(event)) return 'success';
  return coaching.isOpen(event) ? 'warning' : 'neutral';
};

/** "14 / 20", or "14" without a limit. */
const takenPlaces = (event: EventsUserView) => {
  const taken = event.attending_count ?? 0;
  return event.maxAttendees ? `${taken} / ${event.maxAttendees}` : String(taken);
};
