import { useDialogs } from '@/contexts/DialogsProvider';
import { errorReason } from '@/lib/userError';
import { useHandoverKeyMutation } from '@/tanstack/items';
import { captureException } from '@sentry/react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { KeyHandOverDialog } from './dialogs/KeyHandOverDialog';

export type HandOver = (item: FullItemHolder, shownUser: User | null, recipient: User) => Promise<void>;

/** Passes an item on to another person, after a confirmation. */
export const useHandOver = () => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const handOverMutation = useHandoverKeyMutation();

  /** Confirms with `shownUser` in the dialog, then records `recipient` as the new holder. */
  const handOver: HandOver = async (item, shownUser, recipient) => {
    const confirmed = await dialogs.open(KeyHandOverDialog, { itemHolder: item, selectedUser: shownUser });
    if (!confirmed) return;
    handOverMutation.mutate(
      { keyHolder: item, user: recipient },
      {
        onSuccess: () => toast.success(t('keys.screen.handoverSuccess')),
        onError: (error) => {
          captureException(error);
          toast.error(t('keyHandOverError', { error: errorReason(error) }));
        },
      }
    );
  };

  return { handOver, pendingItemId: handOverMutation.isPending ? handOverMutation.variables?.keyHolder.id : undefined };
};
