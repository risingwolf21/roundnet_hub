import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EventRow } from '@/features/events/components/EventRow';
import type { EventDay } from '@/features/events/eventDays';
import type { EventsUserView } from '@/types/supabaseTypes';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { CoachLine, TakeTraining } from './TrainingParts';
import type { Coaching } from './useCoaching';

/** The trainings as a table with a heading row per day, for wide screens. */
export const TrainingTable = ({
  days,
  coaching,
  selectedEventId,
  onOpen,
}: {
  days: EventDay[];
  coaching: Coaching;
  selectedEventId: string | undefined;
  onOpen: (event: EventsUserView) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="@container overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="pl-4">{t('events.list.columnDate')}</TableHead>
            <TableHead>{t('events.list.columnEvent')}</TableHead>
            <TableHead className="hidden @2xl:table-cell">{t('events.list.columnGroup')}</TableHead>
            <TableHead>{t('events.list.columnPlaces')}</TableHead>
            <TableHead>{t('coaching.columnTrainer')}</TableHead>
            <TableHead className="pr-4" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {days.map((day) => (
            <Fragment key={day.key}>
              <DayRow day={day} />
              {day.events.map((event) => (
                <EventRow
                  key={event.id}
                  event={event}
                  readOnly
                  selected={event.id === selectedEventId}
                  attendanceUpdating={coaching.isSaving(event)}
                  attendEvent={() => {}}
                  declineEvent={() => {}}
                  extra={<CoachLine event={event} coaching={coaching} />}
                  // Without an action a cancelled event shows the list's "Abgesagt" badge.
                  action={event.isCancelled ? undefined : <TakeTraining event={event} coaching={coaching} />}
                  onClick={() => onOpen(event)}
                />
              ))}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

const DayRow = ({ day }: { day: EventDay }) => (
  <TableRow className="bg-muted/20 hover:bg-muted/20">
    <TableCell colSpan={6} className="pl-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {day.title} · {day.events.length}
    </TableCell>
  </TableRow>
);
