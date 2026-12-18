import FeatureLockedRouteElement from '@/components/FeatureLockedRouteElement';
import { useMatch } from 'react-router';
import { EventNoAccess } from './EventInformation/EventNoAccess';

/** /training without the events feature: an event link says which group to join, the rest is locked. */
const TrainingLocked = () => {
  const eventLink = useMatch('/training/event/:selectedEventId');
  if (eventLink) return <EventNoAccess eventId={eventLink.params.selectedEventId} />;
  return <FeatureLockedRouteElement />;
};

export default TrainingLocked;
