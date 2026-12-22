import { ListSkeleton } from '@/components/list/ListParts';
import { Skeleton } from '@/components/ui/skeleton';
import { useUpdateAttendanceMutation } from '@/tanstack/events';
import type { EventsUserView } from '@/types/supabaseTypes';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { EventItem } from '../events/components/EventItem';
import { attendingState } from './homeEvents';
import { NextEventCard } from './NextEventCard';
import { SectionEmpty, SectionError, SectionHeader } from './SectionParts';

/** The next event as a big card and the ones after it as a list. Each can be answered right here. */
export const EventsSection = ({
  next,
  following,
  now,
  isLoading,
  isError,
  onRetry,
}: {
  next: EventsUserView | undefined;
  following: EventsUserView[];
  now: Date;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useGrants();
  const updateAttendance = useUpdateAttendanceMutation();

  const openEvent = (event: EventsUserView) => navigate(`/training/event/${event.id}`);
  const answer = (event: EventsUserView, newState: EventAttendance) =>
    updateAttendance.mutate({ user, event, newState });
  // Offline (paused) the answer is shown right away and sent later, so nothing spins.
  const isSaving = (event: EventsUserView) =>
    updateAttendance.isPending && !updateAttendance.isPaused && updateAttendance.variables?.event.id === event.id;

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-52 w-full rounded-xl" />
        <ListSkeleton rows={2} />
      </div>
    );
  }
  if (isError) return <SectionError message={t('home.eventsLoadError')} onRetry={onRetry} />;
  return (
    <>
      {next ? (
        <NextEventCard
          event={next}
          now={now}
          pending={isSaving(next)}
          onOpen={() => openEvent(next)}
          onAnswer={(state) => answer(next, state)}
        />
      ) : (
        <SectionEmpty message={t('home.noUpcomingEvents')} />
      )}
      {following.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeader title={t('home.upcoming')} onSeeAll={() => navigate('/training/list')} />
          {following.map((event) => (
            <EventItem
              key={event.id}
              event={event}
              attendanceUpdating={isSaving(event)}
              onClick={() => openEvent(event)}
              attendEvent={() => answer(event, attendingState(event))}
              declineEvent={() => answer(event, 'Declined')}
            />
          ))}
        </section>
      )}
    </>
  );
};
