import { DangerZone } from '@/components/DangerZone';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useResetCalendarFeedToken } from '@/tanstack/user';
import { RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { MonthCard } from './calendar/MonthCard';
import { SubscribeCard } from './calendar/SubscribeCard';

export const CalendarTab = ({ userAttendance }: { userAttendance: Date[] }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const resetToken = useResetCalendarFeedToken();

  /** Makes a new secret link; calendars that use the old one get no more updates. */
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
    <div className="flex flex-col gap-3">
      <MonthCard attendedDates={userAttendance} />
      <SubscribeCard />
      <DangerZone
        description={t('profile.calendar.resetDescription')}
        actionLabel={t('profile.calendar.reset')}
        icon={<RotateCcw />}
        loading={resetToken.isPending}
        onAction={resetLink}
      />
    </div>
  );
};
