import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useResetCalendarFeedToken } from '@/tanstack/user';
import { RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** Makes a new secret link; calendars that use the old one get no more updates. Rarely needed, so a quiet row. */
export const ResetLinkRow = () => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const resetToken = useResetCalendarFeedToken();

  const resetLink = async () => {
    const confirmed = await dialogs.confirm(t('profile.calendar.resetConfirm'), {
      okText: t('profile.calendar.reset'),
      cancelText: t('common.cancel'),
    });
    if (!confirmed) return;
    resetToken.mutate(undefined, {
      onSuccess: () => toast.success(t('profile.calendar.resetSuccess')),
      onError: () => toast.error(t('profile.calendar.resetError')),
    });
  };

  return (
    <button
      type="button"
      disabled={resetToken.isPending}
      onClick={resetLink}
      className="flex min-h-11 items-center gap-3 rounded-lg px-1 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/50 active:bg-muted"
    >
      {resetToken.isPending ? <Spinner /> : <RotateCcw className="size-4 shrink-0" />}
      <span className="flex flex-col">
        {t('profile.calendar.resetQuestion')}
        <span className="font-medium text-foreground">{t('profile.calendar.reset')}</span>
      </span>
    </button>
  );
};
