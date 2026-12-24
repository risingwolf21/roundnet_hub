import { Card, CardContent } from '@/components/ui/card';
import { TabsContent } from '@/components/ui/tabs';
import { EventsUserView } from '@/types/supabaseTypes';
import { nameOfRecurrence } from '@/utils';
import { cn } from '@/lib/utils';
import { differenceInMinutes, isSameDay } from 'date-fns';
import { MapPin } from 'lucide-react';
import { Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { routeUrl } from '../../place';
import { PlaceType } from '../../types';

const EventLocationMap = lazy(() => import('./EventLocationMap'));

const EventDetailsTab = ({
  event,
  selectedEventPlace,
}: {
  event: EventsUserView;
  selectedEventPlace: PlaceType | null;
}) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const start = new Date(event.startingDateTime);
  const meeting = event.meetingDateTime ? new Date(event.meetingDateTime) : null;
  const minutesBefore = meeting ? differenceInMinutes(start, meeting) : 0;
  const hasRecurrence = event.recurrence !== 'None';

  return (
    <TabsContent value="information" className="m-0">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <p
            className={cn(
              'whitespace-pre-wrap leading-relaxed',
              event.description ? 'text-foreground/90' : 'text-muted-foreground'
            )}
          >
            {event.description || t('events.detailsTab.noDescription')}
          </p>

          {(meeting || hasRecurrence) && (
            <div className="grid grid-cols-2 gap-3 border-t pt-4">
              {meeting && (
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{t('events.detailsTab.meetingPoint')}</p>
                  <p className="font-semibold tabular-nums">
                    {isSameDay(meeting, start)
                      ? new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(meeting)
                      : new Intl.DateTimeFormat(lang, {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(meeting)}
                    {minutesBefore > 0 && ` · ${t('events.detailsTab.minutesBefore', { count: minutesBefore })}`}
                  </p>
                </div>
              )}
              {hasRecurrence && (
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{t('events.detailsTab.recurrence')}</p>
                  <p className="font-semibold">{nameOfRecurrence(event.recurrence)}</p>
                </div>
              )}
            </div>
          )}

          {selectedEventPlace && (
            <a
              href={routeUrl(selectedEventPlace)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('events.detailsTab.planRouteTo', { place: selectedEventPlace.name })}
              className="relative block h-40 w-full overflow-hidden rounded-lg border bg-muted"
            >
              <Suspense fallback={<div className="h-full w-full bg-muted animate-pulse" />}>
                <EventLocationMap
                  lat={selectedEventPlace.lat}
                  lon={selectedEventPlace.lon}
                  style={{ width: '100%', height: '100%', zIndex: 10 }}
                />
              </Suspense>
              <span className="absolute right-2.5 bottom-2.5 z-20 flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm">
                <MapPin className="size-4 text-primary" aria-hidden="true" />
                {t('events.information.planRoute')}
              </span>
            </a>
          )}
        </CardContent>
      </Card>
    </TabsContent>
  );
};

export default EventDetailsTab;
