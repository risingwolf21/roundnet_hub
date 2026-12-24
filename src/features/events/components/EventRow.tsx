import { Badge } from '@/components/ui/badge';
import { TableCell, TableRow } from '@/components/ui/table';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { EventsUserView } from '@/types/supabaseTypes';
import { Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { eventTimeRange, isClosed, isFull } from '../eventStatus';
import { placeName } from '../place';
import { RequiredItemMissingHint } from '../requiredItems';
import { DateTile } from './DateTile';
import { EventAnswer } from './EventAnswer';
import { EventItemProps } from './EventItem';

/** The same event as EventItem, as a table row for wide screens. */
export const EventRow = ({
  event,
  onClick,
  attendEvent,
  declineEvent,
  attendanceUpdating,
  readOnly = false,
  selected = false,
  extra,
  action,
}: Omit<EventItemProps, 'tone' | 'groupDetail'>) => {
  const { i18n } = useTranslation();
  const closed = isClosed(event);
  const place = placeName(event.place);

  return (
    <TableRow
      onClick={onClick}
      aria-current={selected || undefined}
      className={cn(
        'cursor-pointer',
        selected && 'bg-primary/5 shadow-[inset_4px_0_0_var(--primary)] hover:bg-primary/5'
      )}
    >
      <TableCell className="pl-4">
        <div className="flex items-center gap-3">
          <DateTile date={new Date(event.startingDateTime)} color={event.group?.color} muted={closed} />
          <span className="text-muted-foreground tabular-nums">{eventTimeRange(event, i18n.resolvedLanguage)}</span>
        </div>
      </TableCell>
      <TableCell>
        <div className="min-w-0 max-w-72">
          {/* The button makes the row reachable by keyboard; the row handles the click. */}
          <button
            type="button"
            className={cn('block max-w-full truncate text-left font-semibold', closed && 'text-muted-foreground')}
          >
            {event.title}
          </button>
          {place && <div className="truncate text-xs text-muted-foreground">{place}</div>}
          {!readOnly && <RequiredItemMissingHint event={event} />}
        </div>
      </TableCell>
      <TableCell className="hidden @2xl:table-cell">
        {event.group?.name && (
          <Badge variant="outline">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: visibleColor(event.group.color) }}
            />
            {event.group.name}
          </Badge>
        )}
      </TableCell>
      <TableCell>
        <Places event={event} />
      </TableCell>
      {extra !== undefined && <TableCell>{extra}</TableCell>}
      <TableCell className="pr-4">
        {action ?? (
          <EventAnswer
            event={event}
            readOnly={readOnly}
            attendEvent={attendEvent}
            declineEvent={declineEvent}
            attendanceUpdating={attendanceUpdating}
          />
        )}
      </TableCell>
    </TableRow>
  );
};

/** "14 / 20" with a small bar, or only the number of attendees when there is no limit. */
const Places = ({ event }: { event: EventsUserView }) => {
  const attending = event.attending_count ?? 0;
  if (!event.maxAttendees) {
    return (
      <span className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
        <Users className="size-3.5" />
        {attending}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2 tabular-nums">
      <div className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full', isFull(event) ? 'bg-warning' : 'bg-success')}
          style={{ width: `${Math.min(100, (attending / event.maxAttendees) * 100)}%` }}
        />
      </div>
      {attending} / {event.maxAttendees}
    </div>
  );
};
