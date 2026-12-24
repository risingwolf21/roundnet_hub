import { DatePicker } from '@/components/ui/date-picker';
import { useDialogs } from '@/contexts/DialogsProvider';
import { FieldHint, FormSection, ToggleRow } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { useEvents } from '@/tanstack/events';
import { addDays, format } from 'date-fns';
import { CalendarDays, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FormValues } from './values';

/** For how many days an announcement is pinned unless another date is chosen. */
const DEFAULT_PIN_DAYS = 7;

/** Linked event, pinning and comments. */
export const OptionsSection = ({
  values,
  change,
  hasEventError,
}: {
  values: FormValues;
  change: (changes: Partial<FormValues>) => void;
  hasEventError: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <FormSection icon={SlidersHorizontal} title={t('announcements.form.options')}>
      <ToggleRow
        id="announcement-link-event"
        title={t('announcements.form.linkEvent')}
        description={t('announcements.form.linkEventHint')}
        checked={values.isEventLinked}
        onCheckedChange={(isEventLinked) => change({ isEventLinked })}
      >
        <EventButton eventId={values.eventId} onPick={(eventId) => change({ eventId })} hasError={hasEventError} />
        {hasEventError && <FieldHint error>{t('announcements.form.eventRequired')}</FieldHint>}
      </ToggleRow>
      <ToggleRow
        id="announcement-pin"
        title={t('announcements.form.pin')}
        description={t('announcements.form.pinHint')}
        checked={values.pinnedUntil !== null}
        onCheckedChange={(checked) => change({ pinnedUntil: checked ? addDays(new Date(), DEFAULT_PIN_DAYS) : null })}
      >
        <DatePicker
          id="announcement-pinned-until"
          placeholder={t('announcements.form.pinUntil')}
          className="w-full"
          value={values.pinnedUntil ?? undefined}
          onValueChange={(date) => date && change({ pinnedUntil: date })}
        />
      </ToggleRow>
      <ToggleRow
        id="announcement-comments"
        title={t('announcements.comments.allow')}
        description={t('announcements.comments.allowHint')}
        checked={values.commentsEnabled}
        onCheckedChange={(commentsEnabled) => change({ commentsEnabled })}
      />
    </FormSection>
  );
};

/** Shows the chosen event and opens the list of upcoming ones. */
const EventButton = ({
  eventId,
  onPick,
  hasError,
}: {
  eventId: string | null;
  onPick: (eventId: string) => void;
  hasError: boolean;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { data: upcoming = [] } = useEvents('upcoming');

  const label = () => {
    if (!eventId) return t('announcements.form.chooseEvent');
    // An event that is over is not in the list of upcoming ones.
    return upcoming.find((event) => event.id === eventId)?.title ?? t('announcements.form.eventChosen');
  };

  const pickEvent = async () => {
    const options = upcoming.map((event) => ({
      value: event.id,
      label: `${format(new Date(event.startingDateTime), 'dd.MM.')} · ${event.title}`,
    }));
    const id = await dialogs.selectSingleOption(options, eventId);
    if (id) onPick(id);
  };

  return (
    <button
      type="button"
      className={cn(
        'flex items-center gap-3 rounded-lg border bg-background px-3 py-2.5 text-left',
        hasError && 'border-destructive'
      )}
      onClick={pickEvent}
    >
      <CalendarDays className="size-4 text-muted-foreground" />
      <span className={cn('flex-1 truncate text-sm', !eventId && 'text-muted-foreground')}>{label()}</span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </button>
  );
};
