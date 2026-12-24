import { useGrants } from '@/features/auth/GrantsContext';
import { userErrorMessage } from '@/lib/userError';
import { useCoachingEvents, useTrainers, useUpdateAttendanceMutation } from '@/tanstack/events';
import type { EventsUserView } from '@/types/supabaseTypes';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** The trainings a coach can see, who coaches them, and taking one. */
export function useCoaching() {
  const { t, i18n } = useTranslation();
  const { user } = useGrants();
  const { data: allEvents = [], isLoading, error, refetch } = useCoachingEvents();
  // Events switched to "Trainer benötigt" off (e.g. a Christmas party) are not listed.
  const events = useMemo(() => allEvents.filter((event) => event.needs_trainer !== false), [allEvents]);
  const eventIds = useMemo(() => events.map((event) => event.id), [events]);
  const trainers = useTrainers(eventIds);
  const updateAttendance = useUpdateAttendanceMutation();

  const isMine = (event: EventsUserView) => event.user_state === 'AttendingAsTrainer';

  /** The coaches' names; undefined until they are loaded. */
  const coachesOf = (event: EventsUserView): string[] | undefined => {
    if (!trainers.data) return undefined;
    const others = trainers.data
      .filter((trainer) => trainer.event === event.id && trainer.user.id !== user.id)
      .map((trainer) => trainer.user.name ?? '');
    // My own answer comes from the event, because that one changes right away when tapping.
    return isMine(event) ? [t('coaching.you'), ...others] : others;
  };

  /** Nobody coaches it yet. */
  const isOpen = (event: EventsUserView) => !event.isCancelled && coachesOf(event)?.length === 0;

  const answer = (event: EventsUserView, newState: EventAttendance, onSuccess?: () => void) =>
    updateAttendance.mutate(
      { event, user, newState },
      { onSuccess, onError: (failure) => toast.error(userErrorMessage(failure, 'coaching.updateError')) }
    );

  /** Signs me up as coach, with an undo back to my answer from before. */
  const take = (event: EventsUserView) => {
    const previous = event.user_state ?? 'Unanswered';
    const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: 'short', day: 'numeric', month: 'short' });
    answer(event, 'AttendingAsTrainer', () =>
      toast.success(t('coaching.taken', { title: event.title, date: date.format(new Date(event.startingDateTime)) }), {
        action: { label: t('coaching.undo'), onClick: () => answer(event, previous) },
      })
    );
  };

  /** My answer is being saved. Offline (paused) it is shown right away and sent later. */
  const isSaving = (event: EventsUserView) =>
    updateAttendance.isPending && !updateAttendance.isPaused && updateAttendance.context?.event.id === event.id;

  return {
    events,
    isLoading,
    error,
    reloadEvents: refetch,
    reloadAll: () => Promise.all([refetch(), trainers.refetch()]),
    coachesOf,
    isMine,
    isOpen,
    isSaving,
    take,
  };
}

export type Coaching = ReturnType<typeof useCoaching>;
