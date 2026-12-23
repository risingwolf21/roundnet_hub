import { CalendarCheck, Clock, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** What the trial includes: how many trainings, and for how long. */
export const InviteDetails = ({ eventLimit }: { eventLimit: number }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <Detail
        icon={CalendarCheck}
        title={t('trials.invite.trainings', { count: eventLimit })}
        hint={t('trials.invite.trainingsHint')}
      />
      <Detail icon={Clock} title={t('trials.invite.period')} hint={t('trials.invite.periodHint')} />
    </div>
  );
};

const Detail = ({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) => (
  <div className="flex items-center gap-3">
    <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
      <Icon className="size-4" aria-hidden />
    </div>
    <div className="min-w-0">
      <div className="text-sm font-medium">{title}</div>
      <div className="text-xs text-muted-foreground">{hint}</div>
    </div>
  </div>
);
