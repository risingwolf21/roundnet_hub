import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { Has } from '@/hooks/useGrants';
import { userErrorMessage } from '@/lib/userError';
import { useCancelTrainingMutation, useDeleteTrainingMutation } from '@/tanstack/events';
import { EventsUserView } from '@/types/supabaseTypes';
import { captureException } from '@sentry/react';
import { Ban, CircleCheck, EllipsisVertical, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { CreateOrUpdateEventDialog } from '../dialogs/CreateOrUpdateEventDialog';
import { DeleteEventDialog } from '../dialogs/DeleteEventDialog';
import { EditEventOptionsDialog } from '../dialogs/EditEventOptionsDialog';

/** The ⋮ menu of the event page: edit, cancel (or let it take place again) and delete. */
export const EventMenu = ({ event, bringItems }: { event: EventsUserView; bringItems: BringItems[] }) => {
  const { t } = useTranslation();
  const editEvent = useEditEvent(event, bringItems);
  const toggleCancelled = useToggleCancelled(event);
  const deleteEvent = useDeleteEvent(event);

  return (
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
            <DropdownMenuItem className={'text-base'} onClick={editEvent}>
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
            <DropdownMenuItem className={'text-base'} onClick={toggleCancelled}>
              {event.isCancelled ? <CircleCheck /> : <Ban />}
              {event.isCancelled ? t('events.information.reinstateAction') : t('events.information.cancelAction')}
            </DropdownMenuItem>
          </Has>

          <Has perm={'event.delete'}>
            <DropdownMenuItem variant="destructive" className={'text-base'} onClick={deleteEvent}>
              <Trash2 />
              {t('common.delete')}
            </DropdownMenuItem>
          </Has>
        </DropdownMenuContent>
      </DropdownMenu>
    </Has>
  );
};

/** Asks whether to change only this event or the following ones too, then opens the event form. */
const useEditEvent = (event: EventsUserView, bringItems: BringItems[]) => {
  const dialogs = useDialogs();

  return async () => {
    const option = await dialogs.open(EditEventOptionsDialog);
    if (!option) return;

    // The form works on the table row, while the event page has the view with the joined group.
    const eventRow = {
      ...event,
      items_enabled: false,
      group: event.group?.id ?? null,
      reminder_before: null,
      reminder_sent_at: null,
    } as unknown as EventTable;
    await dialogs.open(CreateOrUpdateEventDialog, {
      event: eventRow,
      eventGroup: event.group,
      option,
      items: bringItems,
    });
  };
};

/** Cancels the event, or lets a cancelled one take place again, after asking. */
const useToggleCancelled = (event: EventsUserView) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const cancelTraining = useCancelTrainingMutation();

  return async () => {
    const title = event.isCancelled
      ? t('events.information.reinstateTrainingTitle')
      : t('events.information.cancelTrainingTitle');
    const message = event.isCancelled
      ? t('events.information.reinstateTrainingMessage')
      : t('events.information.cancelTrainingMessage');

    const confirmed = await dialogs.confirm(title, { title, message });
    if (!confirmed) return;
    cancelTraining.mutate({ event, isCancelled: !event.isCancelled }, { onError: showMutationError });
  };
};

/** Asks what to delete (this event or also the following ones), deletes it and goes back to the list. */
const useDeleteEvent = (event: EventsUserView) => {
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const { user } = useGrants();
  const deleteTraining = useDeleteTrainingMutation();

  return async () => {
    const type = await dialogs.open(DeleteEventDialog);
    if (!type) return;
    deleteTraining.mutate(
      { event, type, currentUser: user },
      { onSuccess: () => navigate('/training/list', { replace: true }), onError: showMutationError }
    );
  };
};

const showMutationError = (error: Error) => {
  captureException(error);
  toast.error(userErrorMessage(error, 'errors.mutation'));
};
