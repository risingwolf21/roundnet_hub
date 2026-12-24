import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useGrants } from '@/features/auth/GrantsContext';
import { Has } from '@/hooks/useGrants';
import { useEventMatches } from '@/tanstack/events';
import { EventsUserView, FullAttendance, FullComment, isAttending } from '@/types/supabaseTypes';
import { useTranslation } from 'react-i18next';
import { PlaceType } from '../types';
import AttendanceTab from './tabs/AttendanceTab';
import BringItemsTab from './tabs/BringItemsTab';
import CommentsTab from './tabs/CommentsTab';
import EventDetailsTab from './tabs/EventDetailsTab';
import MatchesTab from './tabs/MatchesTab';

/** The tabs of the event page: details, attendees, things to bring, chat and matches. */
export const EventTabs = ({
  event,
  place,
  attendance,
  comments,
  bringItems,
  readOnly,
}: {
  event: EventsUserView;
  place: PlaceType | null;
  attendance: FullAttendance[];
  comments: FullComment[];
  bringItems: BringItems[];
  readOnly: boolean;
}) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: matches = [] } = useEventMatches(event.id);

  const attendingCount = attendance.filter((entry) => isAttending(entry.state)).length;
  const commentCount = comments.reduce((count, comment) => count + 1 + comment.replies.length, 0);
  const hasBringItems = bringItems.length > 0;

  return (
    <Tabs defaultValue={'information'} className="w-full mt-3">
      <TabsList className="flex !h-12 w-full justify-start gap-1 overflow-x-auto overscroll-y-none rounded-xl p-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <EventTab value="information" label={t('events.information.tabInformation')} />
        <EventTab value="attendance" label={t('events.information.tabAttendance')} count={attendingCount} />
        {hasBringItems && <EventTab value="bring-items" label={t('events.bringItems.tab')} count={bringItems.length} />}
        <EventTab value="comments" label={t('events.information.tabComments')} count={commentCount} />
        <Has feat={'games'}>
          <EventTab value="matches" label={t('events.information.tabMatches')} count={matches.length} />
        </Has>
      </TabsList>
      <div className="pt-1">
        <EventDetailsTab event={event} selectedEventPlace={place} />
        <AttendanceTab event={event} attendance={attendance} readOnly={readOnly} />
        <CommentsTab event={event} user={user} comments={comments} readOnly={readOnly} />
        <MatchesTab matches={matches} event={event} readOnly={readOnly} />
        {hasBringItems && <BringItemsTab eventId={event.id} />}
      </div>
    </Tabs>
  );
};

const EventTab = ({ value, label, count }: { value: string; label: string; count?: number }) => (
  <TabsTrigger value={value} className="h-10 flex-none grow px-3 font-semibold">
    {label}
    {count !== undefined && <span className="font-normal tabular-nums text-muted-foreground">{count}</span>}
  </TabsTrigger>
);
