import { DatePicker } from '@/components/ui/date-picker';
import { Field, FieldLabel } from '@/components/ui/field';
import { TimePicker } from '@/components/ui/time-picker';
import { formatDateToDatabase } from '@/utils';
import { add, addDays, addMilliseconds, differenceInCalendarDays, differenceInMinutes, isSameDay, set } from 'date-fns';
import { CalendarClock } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldHint, FormSection, ToggleRow } from '../EventFormParts';
import { EventSectionProps, moveStart, onDayOf } from './eventDraft';
import { EventProblem } from './eventProblems';

/** Same as the hint under the switch (`events.creation.meetingHint`). */
const DEFAULT_MEETING_MINUTES_BEFORE = 15;

/** Day, start and end, plus the optional end on another day and the meet-up time. */
export const DateTimeSection = ({ event, changeEvent, problems }: EventSectionProps & { problems: EventProblem[] }) => {
  const { t } = useTranslation();
  const start = new Date(event.startingDateTime);
  const end = new Date(event.endDateTime);
  const endBeforeStart = problems.includes('endBeforeStart');

  const changeStartDay = (day: Date | undefined) => {
    if (!day) return;
    const newStart = onDayOf(day, start);
    // Whole days instead of milliseconds, so a clock change in between doesn't move the times.
    const daysMoved = differenceInCalendarDays(newStart, start);
    changeEvent(moveStart(event, newStart, (date) => addDays(date, daysMoved)));
  };

  const changeStartTime = (newStart: Date | undefined) => {
    if (!newStart) return;
    const millisecondsMoved = newStart.getTime() - start.getTime();
    changeEvent(moveStart(event, newStart, (date) => addMilliseconds(date, millisecondsMoved)));
  };

  return (
    <FormSection icon={CalendarClock} title={t('events.creation.dateTimes')}>
      <Field className="gap-1.5">
        <FieldLabel htmlFor="event-startdate">{t('events.creation.date')}</FieldLabel>
        <DatePicker
          id="event-startdate"
          placeholder={t('costs.date')}
          className="w-full"
          value={start}
          onValueChange={changeStartDay}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field className="gap-1.5">
          <FieldLabel htmlFor="event-starttime">{t('events.creation.from')}</FieldLabel>
          <TimePicker id="event-starttime" className="!w-full" value={start} onValueChange={changeStartTime} />
        </Field>
        <Field className="gap-1.5" data-invalid={endBeforeStart}>
          <FieldLabel htmlFor="event-endtime">{t('events.creation.until')}</FieldLabel>
          <TimePicker
            id="event-endtime"
            className="!w-full"
            value={end}
            onValueChange={(newEnd) => newEnd && changeEvent({ endDateTime: formatDateToDatabase(newEnd) })}
          />
        </Field>
      </div>
      {endBeforeStart ? (
        <FieldHint error>{t('events.creation.endBeforeStart')}</FieldHint>
      ) : (
        <FieldHint>{t('events.creation.duration', { value: durationLabel(start, end) })}</FieldHint>
      )}

      <EndDayRow event={event} changeEvent={changeEvent} />
      <MeetingTimeRow event={event} changeEvent={changeEvent} />
    </FormSection>
  );
};

/** "2 h" or "1 h 30 min". */
const durationLabel = (start: Date, end: Date) => {
  const totalMinutes = differenceInMinutes(end, start);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
};

const EndDayRow = ({ event, changeEvent }: EventSectionProps) => {
  const { t } = useTranslation();
  const start = new Date(event.startingDateTime);
  const end = new Date(event.endDateTime);
  // Off for a new event, even when its default end falls after midnight.
  const [endsOnOtherDay, setEndsOnOtherDay] = useState(() => !!event.id && !isSameDay(start, end));

  const changeEnd = (newEnd: Date) => changeEvent({ endDateTime: formatDateToDatabase(newEnd) });
  const toggle = (checked: boolean) => {
    setEndsOnOtherDay(checked);
    changeEnd(checked ? addDays(end, 1) : onDayOf(start, end));
  };

  return (
    <ToggleRow
      id="event-multiday"
      title={t('events.creation.endsOnOtherDay')}
      checked={endsOnOtherDay}
      onCheckedChange={toggle}
    >
      <DatePicker
        id="event-enddate"
        placeholder={t('costs.date')}
        className="w-full"
        value={end}
        onValueChange={(day) => day && changeEnd(onDayOf(day, end))}
      />
    </ToggleRow>
  );
};

const MeetingTimeRow = ({ event, changeEvent }: EventSectionProps) => {
  const { t } = useTranslation();
  const start = new Date(event.startingDateTime);

  const toggle = (checked: boolean) => {
    const defaultMeeting = add(start, { minutes: -DEFAULT_MEETING_MINUTES_BEFORE });
    changeEvent({ meetingDateTime: checked ? formatDateToDatabase(defaultMeeting) : null });
  };

  // The meet-up is always on the day of the event.
  const changeTime = (time: Date | undefined) => {
    if (!time) return;
    const meeting = set(start, { hours: time.getHours(), minutes: time.getMinutes() });
    changeEvent({ meetingDateTime: formatDateToDatabase(meeting) });
  };

  return (
    <ToggleRow
      id="event-meetingdatetime-enabled"
      title={t('events.creation.meetingBeforeTraining')}
      description={t('events.creation.meetingHint')}
      checked={event.meetingDateTime !== null}
      onCheckedChange={toggle}
    >
      <TimePicker
        id="event-meetingdatetime"
        className="!w-full"
        value={event.meetingDateTime ? new Date(event.meetingDateTime) : undefined}
        onValueChange={changeTime}
      />
    </ToggleRow>
  );
};
