import { ListSkeleton } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { FormSection } from '@/features/events/dialogs/EventFormParts';
import { eventTimeRange, isUnanswered } from '@/features/events/eventStatus';
import { placeName } from '@/features/events/place';
import { UPCOMING_WEEKS } from '@/repository/EventRepository';
import { useVisibleEvents } from '@/tanstack/events';
import type { EventsUserView } from '@/types/supabaseTypes';
import { CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { feedEvents, type FeedScope } from './feedEvents';
import { LoadError } from './LoadError';

/** Enough to recognise the own events without pushing the subscribe buttons far down on a phone. */
const PREVIEW_LIMIT = 3;

/** The next events the subscription would add, so people know what they get before they subscribe. */
export const PreviewCard = ({ scope }: { scope: FeedScope }) => {
  const { t } = useTranslation();
  // Not only the own groups: a coach can have accepted a training of a subgroup they are no member of.
  const { data: upcoming, isError, refetch } = useVisibleEvents();

  if (!upcoming && isError) return <LoadError title={t('profile.calendar.eventsLoadError')} onRetry={refetch} />;
  if (!upcoming) return <ListSkeleton rows={PREVIEW_LIMIT} />;

  const events = feedEvents(upcoming, scope);
  if (events.length === 0) return <EmptyPreview scope={scope} />;

  const moreCount = events.length - PREVIEW_LIMIT;
  return (
    <FormSection
      icon={CalendarDays}
      title={t('profile.calendar.previewTitle', { count: events.length, weeks: UPCOMING_WEEKS })}
    >
      <div className="-mt-2 flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">{t('profile.calendar.previewDescription')}</p>
        <ul className="flex flex-col gap-2">
          {events.slice(0, PREVIEW_LIMIT).map((event) => (
            <PreviewEvent key={event.id} event={event} />
          ))}
        </ul>
        {moreCount > 0 && (
          <p className="text-xs text-muted-foreground">{t('profile.calendar.previewMore', { count: moreCount })}</p>
        )}
      </div>
    </FormSection>
  );
};

const EmptyPreview = ({ scope }: { scope: FeedScope }) => {
  const { t } = useTranslation();
  const title = scope === 'all' ? 'profile.calendar.emptyAllTitle' : 'profile.calendar.emptyAttendingTitle';
  const text = scope === 'all' ? 'profile.calendar.emptyAll' : 'profile.calendar.emptyAttending';
  return (
    <FormSection icon={CalendarDays} title={t(title, { weeks: UPCOMING_WEEKS })}>
      <p className="-mt-2 text-xs text-muted-foreground">{t(text)}</p>
    </FormSection>
  );
};

const PreviewEvent = ({ event }: { event: EventsUserView }) => {
  const { t, i18n } = useTranslation();
  const place = placeName(event.place);
  return (
    <li className="flex items-center gap-3">
      <EventDate date={new Date(event.startingDateTime)} />
      <div className="flex min-w-0 flex-1 flex-col rounded-lg bg-primary/10 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-medium">{event.title}</span>
          {isUnanswered(event) && (
            <Badge variant="outline" className="bg-background">
              {t('profile.calendar.unanswered')}
            </Badge>
          )}
        </div>
        <span className="truncate text-xs text-muted-foreground">
          {eventTimeRange(event, i18n.resolvedLanguage)}
          {place && `, ${place}`}
        </span>
      </div>
    </li>
  );
};

/** Weekday, day and month below each other, like in a calendar app. */
const EventDate = ({ date }: { date: Date }) => {
  const { i18n } = useTranslation();
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, options).format(date);
  return (
    <div className="flex w-9 shrink-0 flex-col items-center text-xs leading-tight text-muted-foreground">
      <span>{part({ weekday: 'short' })}</span>
      <span className="text-base leading-tight font-semibold text-foreground tabular-nums">{date.getDate()}</span>
      <span>{part({ month: 'short' })}</span>
    </div>
  );
};
