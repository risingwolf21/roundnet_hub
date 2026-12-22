import { DatePicker } from '@/components/ui/date-picker';
import { Field, FieldLabel } from '@/components/ui/field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TimePicker } from '@/components/ui/time-picker';
import { Has } from '@/hooks/useGrants';
import { formatDateToDatabase } from '@/utils';
import { UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FieldHint, FormSection, Stepper, ToggleRow } from '../EventFormParts';
import { defaultAnswerDeadline, defaultAnswerStart, EventSectionProps, onDayOf } from './eventDraft';
import { EventProblem } from './eventProblems';

// Where the steppers start when a limit is switched on.
const DEFAULT_MAX_ATTENDEES = 12;
const DEFAULT_MAX_TRIAL_ATTENDEES = 2;

/** ISO durations before the deadline; each has its text in `events.creation.reminder<duration>`. */
const REMINDERS = ['PT30M', 'PT1H', 'PT6H', 'PT12H', 'PT24H', 'P2D'];

type ProblemsProps = { problems: EventProblem[] };

/** Who can sign up and when: start, deadline with reminder, seats, trial guests and trainers. */
export const RegistrationSection = ({ event, changeEvent, problems }: EventSectionProps & ProblemsProps) => {
  const { t } = useTranslation();

  return (
    <FormSection icon={UserCheck} title={t('events.creation.sectionRegistration')}>
      <AnswerStartRow event={event} changeEvent={changeEvent} problems={problems} />
      <AnswerDeadlineRow event={event} changeEvent={changeEvent} problems={problems} />

      <ToggleRow
        id="event-maxattendees-enabled"
        title={t('events.creation.maxAttendees')}
        description={t('events.creation.maxAttendeesHint')}
        checked={typeof event.maxAttendees === 'number'}
        onCheckedChange={(checked) => changeEvent({ maxAttendees: checked ? DEFAULT_MAX_ATTENDEES : null })}
      >
        <Stepper
          label={t('events.creation.maxAttendees')}
          value={event.maxAttendees ?? 0}
          onChange={(maxAttendees) => changeEvent({ maxAttendees })}
        />
      </ToggleRow>

      <Has feat="events.trials">
        <TrialGuestsRow event={event} changeEvent={changeEvent} />
      </Has>

      <ToggleRow
        id="event-needs-trainer"
        title={t('events.creation.needsTrainer')}
        description={t('events.creation.needsTrainerHint')}
        checked={event.needs_trainer ?? true}
        onCheckedChange={(checked) => changeEvent({ needs_trainer: checked })}
      />
    </FormSection>
  );
};

const AnswerStartRow = ({ event, changeEvent, problems }: EventSectionProps & ProblemsProps) => {
  const { t } = useTranslation();
  const eventStart = new Date(event.startingDateTime);
  const problem = (['answerStartAfterStart', 'answerStartAfterDeadline'] as const).find((name) =>
    problems.includes(name)
  );

  return (
    <ToggleRow
      id="event-answerstart-enabled"
      title={t('events.creation.answerStart')}
      description={t('events.creation.answerStartHint')}
      checked={!!event.answerStart}
      onCheckedChange={(checked) => changeEvent({ answerStart: checked ? defaultAnswerStart(eventStart) : null })}
    >
      <DateAndTimeFields
        dateId="event-answerstartdate"
        timeId="event-answerstarttime"
        value={event.answerStart}
        onChange={(answerStart) => changeEvent({ answerStart })}
      />
      {problem && <FieldHint error>{t(`events.creation.${problem}`)}</FieldHint>}
    </ToggleRow>
  );
};

const AnswerDeadlineRow = ({ event, changeEvent, problems }: EventSectionProps & ProblemsProps) => {
  const { t } = useTranslation();
  const eventStart = new Date(event.startingDateTime);

  // The reminder counts back from the deadline, so it goes with it.
  const toggle = (checked: boolean) =>
    changeEvent(
      checked ? { answerDeadline: defaultAnswerDeadline(eventStart) } : { answerDeadline: null, reminder_before: null }
    );

  return (
    <ToggleRow
      id="event-deadline-enabled"
      title={t('events.creation.signupDeadline')}
      description={t('events.creation.signupDeadlineHint')}
      checked={!!event.answerDeadline}
      onCheckedChange={toggle}
    >
      <DateAndTimeFields
        dateId="event-signupstartdate"
        timeId="event-signupstarttime"
        value={event.answerDeadline}
        onChange={(answerDeadline) => changeEvent({ answerDeadline })}
      />
      {problems.includes('answerDeadlineAfterStart') && (
        <FieldHint error>{t('events.creation.answerDeadlineAfterStart')}</FieldHint>
      )}
      <ReminderSelect
        value={event.reminder_before}
        onChange={(reminder) => changeEvent({ reminder_before: reminder })}
      />
    </ToggleRow>
  );
};

type DateAndTimeFieldsProps = {
  dateId: string;
  timeId: string;
  value: string | null;
  onChange: (value: string) => void;
};

const DateAndTimeFields = ({ dateId, timeId, value, onChange }: DateAndTimeFieldsProps) => {
  const { t } = useTranslation();
  const date = value ? new Date(value) : undefined;

  return (
    <div className="grid grid-cols-[1fr_7rem] gap-3">
      <DatePicker
        id={dateId}
        placeholder={t('costs.date')}
        className="w-full"
        value={date}
        onValueChange={(day) => day && date && onChange(formatDateToDatabase(onDayOf(day, date)))}
      />
      <TimePicker
        id={timeId}
        className="!w-full"
        value={date}
        onValueChange={(newDate) => newDate && onChange(formatDateToDatabase(newDate))}
      />
    </div>
  );
};

type ReminderSelectProps = { value: string | null; onChange: (value: string | null) => void };

const ReminderSelect = ({ value, onChange }: ReminderSelectProps) => {
  const { t } = useTranslation();

  return (
    <Field className="gap-1.5">
      <FieldLabel>{t('events.creation.reminderBefore')}</FieldLabel>
      <Select value={value ?? ''} onValueChange={(reminder) => onChange(reminder || null)}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={t('events.creation.reminderNone')}>
            {value ? t(`events.creation.reminder${value}`) : t('events.creation.reminderNone')}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">{t('events.creation.reminderNone')}</SelectItem>
          {REMINDERS.map((reminder) => (
            <SelectItem key={reminder} value={reminder}>
              {t(`events.creation.reminder${reminder}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
};

const TrialGuestsRow = ({ event, changeEvent }: EventSectionProps) => {
  const { t } = useTranslation();

  // Without trial guests there is no limit for them either.
  const toggleTrials = (checked: boolean) =>
    changeEvent(checked ? { trials_open: true } : { trials_open: false, max_trial_attendees: null });

  return (
    <ToggleRow
      id="event-trials-open"
      title={t('events.creation.trialsOpen')}
      description={t('events.creation.trialsOpenHint')}
      checked={!!event.trials_open}
      onCheckedChange={toggleTrials}
    >
      <div className="flex flex-col gap-3 border-l-2 pl-3">
        <ToggleRow
          id="event-maxtrial-enabled"
          title={t('events.creation.trialSeatsLimit')}
          description={t('events.creation.maxTrialAttendeesHint')}
          checked={typeof event.max_trial_attendees === 'number'}
          onCheckedChange={(checked) =>
            changeEvent({ max_trial_attendees: checked ? DEFAULT_MAX_TRIAL_ATTENDEES : null })
          }
        >
          <Stepper
            label={t('events.creation.maxTrialAttendees')}
            min={1}
            value={event.max_trial_attendees ?? 1}
            onChange={(seats) => changeEvent({ max_trial_attendees: seats })}
          />
        </ToggleRow>
      </div>
    </ToggleRow>
  );
};
