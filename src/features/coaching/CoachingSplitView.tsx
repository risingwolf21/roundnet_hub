import { EventSplitLayout } from '@/features/events/EventsSplitView';
import CoachingPage from './CoachingPage';

/** /coaching and /coaching/event/:id: on wide screens the trainings stay and the event opens on the right. */
const CoachingSplitView = () => (
  <EventSplitLayout eventPath="/coaching/event/:selectedEventId" list={(id) => <CoachingPage selectedEventId={id} />} />
);

export default CoachingSplitView;
