import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { TimePicker } from '@/components/ui/time-picker';
import { DialogProps } from '@/contexts/DialogsProvider';
import { set } from 'date-fns';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { onDayOf } from './eventDraft';

/** Asks until when a series repeats. Returns the date, 'unset' to repeat forever, or null when cancelled. */
export const SelectRecurrenceEndDialog = ({
  open,
  onClose,
  payload,
}: DialogProps<Date | null, Date | 'unset' | null>) => {
  const { t } = useTranslation();
  const [end, setEnd] = useState(payload);

  const changeDay = (day: Date | undefined) => {
    if (day) setEnd(set(onDayOf(day, end ?? new Date()), { seconds: 0, milliseconds: 0 }));
  };
  const changeTime = (time: Date | undefined) => {
    if (!time) return;
    setEnd(set(end ?? new Date(), { hours: time.getHours(), minutes: time.getMinutes(), seconds: 0, milliseconds: 0 }));
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent>
        <div className="pt-8 flex flex-col gap-4">
          <FieldSet>
            <FieldLegend>{t('events.creation.recurrenceEnd')}</FieldLegend>
            <FieldDescription>{t('events.creation.recurrenceEndQuestion')}</FieldDescription>
            <FieldGroup className="flex-row">
              <Field>
                <FieldLabel htmlFor="date">{t('costs.date')}</FieldLabel>
                <DatePicker
                  id="date"
                  placeholder={t('costs.date')}
                  value={end ?? undefined}
                  onValueChange={changeDay}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="time">{t('events.creation.time')}</FieldLabel>
                <TimePicker id="time" value={end ?? undefined} onValueChange={changeTime} />
              </Field>
            </FieldGroup>
          </FieldSet>

          <Button onClick={() => onClose(end)}>{t('common.save')}</Button>
          <Button disabled={!end} variant="outline" onClick={() => onClose('unset')}>
            <Trash2 />
            {t('events.creation.deleteRecurrenceEnd')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
