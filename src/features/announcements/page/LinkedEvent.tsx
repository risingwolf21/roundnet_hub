import { useEvent } from '@/tanstack/events';
import { format } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router';

/** The event an announcement is about. */
export const LinkedEvent = ({ eventId }: { eventId: string }) => {
  const navigate = useNavigate();
  const { data: event } = useEvent(eventId);
  // Hidden when the reader can't see the event (not in its group) or it was deleted.
  if (!event) return null;
  const start = new Date(event.startingDateTime);
  return (
    <button
      type="button"
      onClick={() => navigate(`/training/event/${event.id}`)}
      className="flex w-full items-center gap-3 rounded-xl border border-l-4 border-l-info bg-card p-2.5 text-left"
    >
      <span className="flex w-11 shrink-0 flex-col items-center rounded-lg bg-info/15 py-1 leading-tight text-info-foreground">
        <span className="text-[10px] font-semibold uppercase">{format(start, 'EEE')}</span>
        <span className="text-lg font-bold">{format(start, 'd')}</span>
        <span className="text-[10px] font-semibold uppercase">{format(start, 'MMM')}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{event.title}</span>
        <span className="block truncate text-xs text-muted-foreground">{format(start, 'HH:mm')}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
};
