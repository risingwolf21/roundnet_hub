import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { formatDateFromDatabase, formatDateToDatabase } from '@/utils';
import { format, isBefore } from 'date-fns';
import { useTranslation } from 'react-i18next';

/** An optional date: the switch turns it on (starting with today) and off, the button opens a calendar. */
export const DateRow = ({
  title,
  value,
  onChange,
}: {
  title: string;
  value: string | null;
  onChange: (value: string | null) => void;
}) => {
  const { t } = useTranslation();
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel className="text-base">{title}</FieldLabel>
        <FieldDescription className="flex gap-4">
          <Popover modal={true}>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  id="date-picker-simple"
                  className="flex-1 justify-start font-normal text-base"
                  disabled={value === null}
                >
                  {value ? format(value, 'PPP') : <span>{t('admin.analytics.datePlaceholder')}</span>}
                </Button>
              }
            />
            <PopoverContent align="start" className="w-auto p-0 pointer-events-auto z-[100]">
              <Calendar
                required
                mode="single"
                selected={formatDateFromDatabase(value) ?? undefined}
                onSelect={(date) => onChange(formatDateToDatabase(date))}
                defaultMonth={new Date()}
                weekStartsOn={1}
                disabled={(day) => isBefore(day, new Date())}
                className="[--cell-size:--spacing(10)] md:[--cell-size:--spacing(12)]"
              />
            </PopoverContent>
          </Popover>
          <div className="flex flex-col items-center justify-center">
            <Switch
              checked={value !== null}
              onCheckedChange={(on) => onChange(on ? formatDateToDatabase(Date.now()) : null)}
            />
          </div>
        </FieldDescription>
      </FieldContent>
    </Field>
  );
};
