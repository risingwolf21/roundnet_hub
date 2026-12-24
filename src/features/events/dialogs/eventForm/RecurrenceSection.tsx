import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { formatDateFromDatabase, formatDateToDatabase } from '@/utils';
import { type EventRecurrence } from '@/utils/rrule';
import { format } from 'date-fns';
import { CalendarX2, Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FormSection } from '../EventFormParts';
import { EventSectionProps, repeats } from './eventDraft';
import { SelectRecurrenceEndDialog } from './SelectRecurrenceEndDialog';

const RECURRENCES: EventRecurrence[] = ['None', 'Weekly', 'Fortnightly', 'Monthly'];

/** How often the event repeats and until when. */
export const RecurrenceSection = ({ event, changeEvent }: EventSectionProps) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();

  const changeRecurrence = (recurrence: EventRecurrence) =>
    changeEvent(recurrence === 'None' ? { recurrence, recurrenceEnd: null } : { recurrence });

  const pickEnd = async () => {
    const end = await dialogs.open(SelectRecurrenceEndDialog, formatDateFromDatabase(event.recurrenceEnd));
    if (!end) return;
    changeEvent({ recurrenceEnd: end === 'unset' ? null : formatDateToDatabase(end) });
  };

  return (
    <FormSection icon={Repeat} title={t('events.creation.recurrence')}>
      <div
        role="radiogroup"
        aria-label={t('events.creation.recurrence')}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {RECURRENCES.map((recurrence) => (
          <Button
            key={recurrence}
            type="button"
            role="radio"
            aria-checked={event.recurrence === recurrence}
            variant={event.recurrence === recurrence ? 'default' : 'outline'}
            onClick={() => changeRecurrence(recurrence)}
          >
            {t(`events.creation.recurrenceShort.${recurrence}`)}
          </Button>
        ))}
      </div>

      {repeats(event) && (
        <div className="flex items-center gap-3 rounded-lg border bg-background p-3">
          <CalendarX2 className="size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">{t('events.creation.recurrenceEnd')}</div>
            <div className="text-xs text-muted-foreground">
              {event.recurrenceEnd
                ? t('events.creation.endsAt', { date: format(event.recurrenceEnd, 'dd.MM.yyyy') })
                : t('events.creation.recurrenceNever')}
            </div>
          </div>
          <Button type="button" variant="outline" onClick={pickEnd}>
            {t('events.creation.change')}
          </Button>
        </div>
      )}
    </FormSection>
  );
};
