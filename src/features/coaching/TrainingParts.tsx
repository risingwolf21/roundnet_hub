import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { eventHasStarted, type EventsUserView } from '@/types/supabaseTypes';
import { Megaphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Coaching } from './useCoaching';

type TrainingProps = { event: EventsUserView; coaching: Coaching };

/** Who coaches the training, or that nobody does yet. */
export const CoachLine = ({ event, coaching }: TrainingProps) => {
  const { t } = useTranslation();
  const coaches = coaching.coachesOf(event);
  if (event.isCancelled || !coaches) return null;
  const hasCoach = coaches.length > 0;
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1.5 text-xs',
        hasCoach ? 'text-foreground' : 'font-medium text-warning'
      )}
    >
      <Megaphone className={cn('size-3.5 shrink-0', hasCoach ? 'text-muted-foreground' : 'text-warning')} />
      <span className="truncate">{hasCoach ? coaches.join(', ') : t('coaching.noCoach')}</span>
    </span>
  );
};

/** One tap takes the training as coach; my own trainings show a badge instead. */
export const TakeTraining = ({ event, coaching }: TrainingProps) => {
  const { t } = useTranslation();
  if (coaching.isMine(event)) {
    return (
      <Badge variant="success">
        <Megaphone />
        {t('events.item.trainer')}
      </Badge>
    );
  }
  return (
    <Button
      variant="outline"
      size="icon-lg"
      className="size-10"
      aria-label={t('coaching.take')}
      disabled={eventHasStarted(event)}
      onClick={(click) => {
        click.stopPropagation(); // the card behind it opens the training
        coaching.take(event);
      }}
    >
      {coaching.isSaving(event) ? <Spinner /> : <Megaphone className="size-5" />}
    </Button>
  );
};
