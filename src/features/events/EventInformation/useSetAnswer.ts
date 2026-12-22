import { useGrants } from '@/features/auth/GrantsContext';
import { trialAttendanceError } from '@/features/trials/trialErrors';
import { userErrorMessage } from '@/lib/userError';
import { useUpdateAttendanceMutation } from '@/tanstack/events';
import { EventsUserView } from '@/types/supabaseTypes';
import { toast } from 'sonner';

/** Saves an answer to the event, the user's own one or (for people who manage attendees) someone else's. */
export const useSetAnswer = (event: EventsUserView) => {
  const { user: currentUser } = useGrants();
  const updateAttendance = useUpdateAttendanceMutation();

  // An answer queued offline (paused) already shows as given, so it doesn't keep the buttons busy.
  const isSaving = updateAttendance.isPending && !updateAttendance.isPaused;

  const setAnswer = (newState: EventAttendance, user: User = currentUser) =>
    updateAttendance.mutate(
      { user, event, newState },
      {
        onError: (error) => {
          // Trial rules already get their own message from the mutation.
          if (trialAttendanceError(error)) return;
          toast.error(userErrorMessage(error, 'events.information.attendanceUpdateError'));
        },
      }
    );

  return { setAnswer, isSaving, savingState: isSaving ? updateAttendance.variables?.newState : undefined };
};
