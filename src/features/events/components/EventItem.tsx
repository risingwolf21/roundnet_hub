import { sideBar, SideBarTone } from '@/components/list/ListParts';
import { Item } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import { EventsUserView } from '@/types/supabaseTypes';
import { isSameDay } from 'date-fns';
import { Clock, MapPin, Users } from 'lucide-react';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { answerHint, eventTimeRange, eventTone, isClosed } from '../eventStatus';
import { placeName } from '../place';
import { RequiredItemMissingHint } from '../requiredItems';
import { DateTile } from './DateTile';
import { EventAnswer } from './EventAnswer';

export type EventItemProps = {
  attendanceUpdating: boolean;
  event: EventsUserView;
  onClick: () => void;
  attendEvent: () => void;
  declineEvent: () => void;
  /** Event of a group the user is no member of: no answer, sign-up or hints, shows the group instead. */
  readOnly?: boolean;
  /** Open next to the list on wide screens. */
  selected?: boolean;
  /** Coach page: left edge, text after the group name, extra lines and the right-hand action instead of the answer. */
  tone?: SideBarTone;
  groupDetail?: string;
  extra?: ReactNode;
  action?: ReactNode;
};

/** An event as a card in a list. The rules for its colour, hint and time are in eventStatus.ts. */
export const EventItem = ({
  event,
  onClick,
  attendEvent,
  declineEvent,
  attendanceUpdating,
  readOnly = false,
  selected = false,
  tone = eventTone(event, readOnly),
  groupDetail,
  extra,
  action,
}: EventItemProps) => {
  const closed = isClosed(event);

  return (
    <Item
      onClick={onClick}
      variant="outline"
      aria-current={selected || undefined}
      className={cn(
        'cursor-pointer flex-nowrap gap-3',
        selected && 'bg-primary/5 ring-1 ring-primary/40',
        sideBar(tone)
      )}
    >
      <DateTile date={new Date(event.startingDateTime)} color={event.group?.color} muted={closed} />

      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
        <span className={cn('line-clamp-2 break-words font-semibold leading-snug', closed && 'text-muted-foreground')}>
          {event.title}
        </span>
        <TimeLine event={event} />
        {readOnly && <GroupLine event={event} detail={groupDetail} />}
        <PlaceLine event={event} />
        {extra}
        {!readOnly && <RequiredItemMissingHint event={event} />}
        {!readOnly && <AnswerHint event={event} />}
      </div>

      <div className="flex shrink-0 items-center">
        {action ?? (
          <EventAnswer
            event={event}
            readOnly={readOnly}
            attendEvent={attendEvent}
            declineEvent={declineEvent}
            attendanceUpdating={attendanceUpdating}
          />
        )}
      </div>
    </Item>
  );
};

const TimeLine = ({ event }: { event: EventsUserView }) => {
  const { i18n } = useTranslation();
  const isOneDay = isSameDay(event.startingDateTime, event.endDateTime);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
      <Clock className="size-3.5 shrink-0" />
      <span className={cn(isOneDay && 'whitespace-nowrap')}>{eventTimeRange(event, i18n.resolvedLanguage)}</span>
    </span>
  );
};

const GroupLine = ({ event, detail }: { event: EventsUserView; detail?: string }) => {
  if (!event.group?.name) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      <Users className="size-3.5 shrink-0" />
      <span className="truncate">{event.group.name}</span>
      {detail && <span className="shrink-0 tabular-nums">· {detail}</span>}
    </span>
  );
};

const PlaceLine = ({ event }: { event: EventsUserView }) => {
  const name = placeName(event.place);
  if (!name) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      <MapPin className="size-3.5 shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  );
};

const AnswerHint = ({ event }: { event: EventsUserView }) => {
  const { t } = useTranslation();
  const hint = answerHint(event, t);
  if (!hint) return null;
  return (
    <span className={cn('text-xs', hint.warn ? 'font-medium text-warning' : 'text-muted-foreground')}>{hint.text}</span>
  );
};
