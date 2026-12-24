import { Button } from '@/components/ui/button';
import { Calendar, CalendarDayButton } from '@/components/ui/calendar';
import { Field } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { formatDateFromDatabase } from '@/utils';
import { format, isAfter, isSameDay, isSameWeek } from 'date-fns';
import { BadgeCheck } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';
import type { CalendarDay, Modifiers } from 'react-day-picker';
import { useTranslation } from 'react-i18next';

/** Picks the day of the points. Days with an entry are marked and, like future days, can't be picked. */
export const DayField = ({
  value,
  onChange,
  enteredAt,
  maxEntriesPerWeek,
}: {
  value: Date | undefined;
  onChange: (day: Date) => void;
  /** When I already entered points in this challenge. */
  enteredAt: string[];
  maxEntriesPerWeek: number | null;
}) => {
  const { t } = useTranslation();
  const enteredDays = enteredAt.map(formatDateFromDatabase).filter((day) => day !== null);

  const isWeekFull = (day: Date) =>
    maxEntriesPerWeek !== null &&
    enteredDays.filter((entered) => isSameWeek(entered, day, { weekStartsOn: 1 })).length >= maxEntriesPerWeek;
  const isBlocked = (day: Date) =>
    isAfter(day, new Date()) || enteredDays.some((entered) => isSameDay(entered, day)) || isWeekFull(day);

  return (
    <Field>
      <Popover modal={true}>
        <PopoverTrigger
          render={
            <Button variant="outline" id="date-picker-simple" className="w-full justify-start font-normal text-base">
              {value ? format(value, 'PPP') : <span>{t('admin.analytics.datePlaceholder')}</span>}
            </Button>
          }
        />
        <PopoverContent align="start" className="w-auto p-0 pointer-events-auto z-[100]">
          <Calendar
            required
            mode="single"
            selected={value}
            onSelect={onChange}
            defaultMonth={value}
            disabled={isBlocked}
            weekStartsOn={1}
            className="[--cell-size:--spacing(10)] md:[--cell-size:--spacing(12)]"
            modifiers={{ booked: enteredDays }}
            components={{ DayButton }}
          />
        </PopoverContent>
      </Popover>
    </Field>
  );
};

/** A day with an entry shows a check instead of its number. */
const DayButton = ({
  children,
  modifiers,
  ...props
}: { day: CalendarDay; modifiers: Modifiers } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <CalendarDayButton modifiers={modifiers} {...props} className={cn(modifiers.booked && 'bg-success !opacity-100')}>
    {modifiers.booked ? <BadgeCheck className="!h-6 !w-6 text-white" /> : children}
  </CalendarDayButton>
);
