import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { useGrants } from '@/features/auth/GrantsContext';
import { visibleColor } from '@/features/groups/groupColor';
import { EventsUserView, FullAttendance, isMemberOfEventGroup, maxAttendeesExceeded } from '@/types/supabaseTypes';
import { formatSafeDateFromDatabase } from '@/utils';
import { Ban, CalendarDays, ChevronRight, Clock, InfoIcon, MapPin } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { routeUrl } from '../place';
import { summarizeRequiredItems } from '../requiredItems';
import { PlaceType } from '../types';
import { eventDateTimeLabels } from './eventDateTime';
import { EventWeather } from './EventWeather';
import { InfoRow } from './InfoRow';
import { RequiredItems } from './RequiredItems';

/** The top card of the event page: what, when, where, and anything unusual about it. */
export const EventSummaryCard = ({
  event,
  attendance,
  place,
  keyHolders,
}: {
  event: EventsUserView;
  attendance: FullAttendance[];
  place: PlaceType | null;
  keyHolders: FullItemHolder[];
}) => {
  const { user } = useGrants();
  const requiredItems = summarizeRequiredItems(event.required_items, keyHolders, attendance, user.id);

  return (
    <Card
      className="border-t-4 border-t-[color:var(--group-color)]"
      style={{ '--group-color': visibleColor(event.group?.color) ?? 'var(--primary)' } as React.CSSProperties}
    >
      <CardContent className="flex flex-col gap-4">
        <Heading event={event} isFull={maxAttendeesExceeded(event, attendance)} />

        <div className="flex flex-col gap-3">
          <DateAndTime event={event} />
          {event.place && <PlaceLink eventPlace={event.place} place={place} />}
          {requiredItems && <RequiredItems event={event} summary={requiredItems} />}
          {place && <EventWeather place={place} date={formatSafeDateFromDatabase(event.startingDateTime)} />}
        </div>

        {event.isCancelled && <CancelledNotice />}
        {!isMemberOfEventGroup(event) && <ViewOnlyNotice group={event.group} />}
      </CardContent>
    </Card>
  );
};

const Heading = ({ event, isFull }: { event: EventsUserView; isFull: boolean }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge
          variant="outline"
          className="font-medium border-[color:var(--group-color)] bg-[color:var(--group-color)]/5 text-[color:var(--group-color)]"
        >
          {event.group?.name || t('events.information.general')}
        </Badge>
        {event.isCancelled && (
          <Badge variant="error">
            <Ban />
            {t('events.information.cancelledBadge')}
          </Badge>
        )}
        {isFull && !event.isCancelled && <Badge variant="warning">{t('events.information.full')}</Badge>}
      </div>
      <CardTitle className="text-xl sm:text-2xl font-semibold leading-tight break-words">{event.title}</CardTitle>
    </div>
  );
};

const DateAndTime = ({ event }: { event: EventsUserView }) => {
  const { t, i18n } = useTranslation();
  const start = new Date(event.startingDateTime);
  const end = event.endDateTime ? new Date(event.endDateTime) : null;
  const labels = eventDateTimeLabels(start, end, i18n.resolvedLanguage, t);

  // Columns sized by their content, so a long time range isn't cut while the date has room to spare.
  return (
    <div className="flex gap-3">
      <div className="min-w-0 flex-auto">
        <InfoRow tinted icon={CalendarDays} title={labels.date} subtitle={labels.weekday} />
      </div>
      <div className="min-w-0 flex-auto">
        <InfoRow tinted icon={Clock} title={labels.time} subtitle={labels.duration} />
      </div>
    </div>
  );
};

/** The place, opening the route to it in Google Maps. */
const PlaceLink = ({ eventPlace, place }: { eventPlace: string; place: PlaceType | null }) => {
  const { t } = useTranslation();
  // An event place that can't be read as a place with coordinates is shown and searched as plain text.
  const name = place?.name || eventPlace;
  return (
    <a
      href={routeUrl(place ?? eventPlace)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('events.detailsTab.planRouteTo', { place: name })}
      className="rounded-lg outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/50 active:opacity-70"
    >
      <InfoRow
        tinted
        icon={MapPin}
        title={name}
        subtitle={place?.description}
        action={<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      />
    </a>
  );
};

const CancelledNotice = () => (
  <Alert variant={'error'}>
    <InfoIcon />
    <AlertTitle>
      <Trans i18nKey="events.information.eventCancelled" components={{ strong: <strong /> }} />
    </AlertTitle>
  </Alert>
);

/** For users outside the event's group: they can look, but not answer or comment. */
const ViewOnlyNotice = ({ group }: { group: EventsUserView['group'] }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Alert variant="info">
      <InfoIcon />
      <AlertTitle>{t('events.information.viewOnlyTitle', { group: group?.name ?? '' })}</AlertTitle>
      <AlertDescription>{t('events.information.viewOnlyDescription')}</AlertDescription>
      {group && (
        <AlertAction>
          <Button variant="outline" onClick={() => navigate(`/groups/${group.id}`)}>
            {t('events.information.viewOnlyGroup')}
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
};
