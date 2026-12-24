import { Calendar, CalendarDayButton } from '@/components/ui/calendar';
import { FormSection } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { isSameDay } from 'date-fns';
import { de, enGB } from 'date-fns/locale';
import { CalendarDays } from 'lucide-react';
import { type ComponentProps, createContext, use } from 'react';
import { Day } from 'react-day-picker';
import { useTranslation } from 'react-i18next';

/** This month as a calendar, with the days of the events the user attends filled in. */
export const MonthCard = ({ attendedDates }: { attendedDates: Date[] }) => {
  const { t, i18n } = useTranslation();
  const dayCount = new Set(attendedDates.map((date) => date.toDateString())).size;
  const monthTitle = new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: 'long', year: 'numeric' }).format(
    new Date()
  );

  return (
    <FormSection icon={CalendarDays} title={monthTitle}>
      <div className="flex items-center gap-3">
        <span className="text-2xl font-semibold tabular-nums">{dayCount}</span>
        <span className="text-xs text-muted-foreground">
          {t('profile.calendar.attendedThisMonth', { count: dayCount })}
        </span>
      </div>
      <AttendedDates value={attendedDates}>
        <Calendar
          mode="single"
          weekStartsOn={1}
          locale={i18n.resolvedLanguage === 'de' ? de : enGB}
          month={new Date()}
          className="w-full p-0"
          classNames={{
            root: 'w-full',
            months: 'w-full',
            month_grid: 'w-full',
            month: 'w-full',
            weekdays: 'flex w-full',
            weekday: 'flex-1 text-center text-xs font-medium text-muted-foreground',
            week: 'flex w-full mt-2',
            day: 'flex-1 aspect-square p-0',
          }}
          components={{ Nav: Nothing, MonthCaption: Nothing, Day: FullWidthDay, DayButton: ReadOnlyDay }}
        />
      </AttendedDates>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="size-3 rounded-full bg-primary" />
        {t('profile.calendar.legendAttending')}
      </div>
    </FormSection>
  );
};

// The calendar creates its days itself, so they get the dates through a context.
const AttendedDates = createContext<Date[]>([]);

const Nothing = () => <></>;

const FullWidthDay = (props: ComponentProps<typeof Day>) => <Day {...props} className="w-full" />;

const ReadOnlyDay = ({ modifiers, day, ...props }: ComponentProps<typeof CalendarDayButton>) => {
  const isAttended = use(AttendedDates).some((date) => isSameDay(date, day.date));
  return (
    <CalendarDayButton
      day={day}
      modifiers={modifiers}
      {...props}
      disabled
      className={cn(
        '!opacity-100 !h-auto !w-full aspect-square rounded-full',
        modifiers.outside && 'text-muted-foreground/50',
        modifiers.today && 'font-semibold ring-2 ring-primary ring-inset',
        isAttended && 'bg-primary text-primary-foreground'
      )}
    />
  );
};
