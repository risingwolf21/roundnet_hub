import { type TrialInvite, trialInviteUrl } from '@/repository/TrialRepository';
import { captureException } from '@sentry/react';
import { t } from 'i18next';
import { toast } from 'sonner';

/** Opens the share sheet of the phone; browsers without one copy the link instead. */
export const shareInvite = async (invite: TrialInvite, groupName: string) => {
  const url = trialInviteUrl(invite.token);
  try {
    if (navigator.share) {
      await navigator.share({ title: t('trials.links.shareTitle', { group: groupName }), url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success(t('trials.links.copied'));
  } catch (error) {
    // Closing the share sheet is not an error.
    if (error instanceof DOMException && error.name === 'AbortError') return;
    captureException(error);
    toast.error(t('trials.links.shareFailed'));
  }
};
