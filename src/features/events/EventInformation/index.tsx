import { PullToRefresh } from '@/components/PullToRefresh';
import { ShareButton } from '@/components/ShareButton';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { useIsWide } from '@/hooks/use-mobile';
import { Has } from '@/hooks/useGrants';
import { cn } from '@/lib/utils';
import { useAttendance, useBringItems, useComments, useEvent } from '@/tanstack/events';
import { eventInThePast, EventsUserView, FullAttendance, isMemberOfEventGroup } from '@/types/supabaseTypes';
import { Volleyball } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConstellationCreationDialog } from '../dialogs/ConstellationsCreationDialog';
import { PlaceType } from '../types';
import { AnswerCard, CoachAnswerCard } from './AnswerCard';
import { AttendanceSummary } from './AttendanceSummary';
import { EventMenu } from './EventMenu';
import { EventSummaryCard } from './EventSummaryCard';
import { EventTabs } from './EventTabs';

/**
 * The page of one event, from top to bottom: summary (EventSummaryCard), the user's own answer (AnswerCard) and
 * the tabs (EventTabs). Users outside the event's group see it read-only; the database enforces that too.
 */
export const EventInformation = ({
  event,
  selectedEventPlace,
  keyHolders,
}: {
  event: EventsUserView;
  selectedEventPlace: PlaceType | null;
  keyHolders: FullItemHolder[];
}) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  // On wide screens the event list stays visible next to the event, so there is nothing to go back to.
  const isWide = useIsWide();
  const { refetch: refetchEvent } = useEvent(event.id);
  const { data: comments = [], refetch: refetchComments } = useComments(event.id);
  const { data: attendance = [], refetch: refetchAttendance } = useAttendance(event.id);
  const { data: bringItems = [] } = useBringItems(event.id);
  const readOnly = !isMemberOfEventGroup(event);

  const refetch = () => {
    refetchEvent();
    refetchComments();
    refetchAttendance();
  };

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('events.information.title')}
        primaryAction={isWide ? null : 'back'}
        navigateBackPath="/training"
        user={user}
        actions={
          <>
            <ShareButton title={event.title} />
            {!readOnly && <EventMenu event={event} bringItems={bringItems} />}
          </>
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className={cn('mx-auto w-full p-4 space-y-4', !isWide && 'max-w-2xl')}>
            <EventSummaryCard
              event={event}
              attendance={attendance}
              place={selectedEventPlace}
              keyHolders={keyHolders}
            />
            {readOnly ? <ReadOnlyAnswers event={event} attendance={attendance} /> : <AnswerCard event={event} />}
            {!readOnly && event.constellations_enabled && (
              <CreateConstellationsButton event={event} attendance={attendance} />
            )}
            <EventTabs
              event={event}
              place={selectedEventPlace}
              attendance={attendance}
              comments={comments}
              bringItems={bringItems}
              readOnly={readOnly}
            />
            <Has perm={'supabase.admin'}>
              <AdminInformation event={event} />
            </Has>
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

/** Who comes, for users who can't answer; coaches can still take the training as trainer. */
const ReadOnlyAnswers = ({ event, attendance }: { event: EventsUserView; attendance: FullAttendance[] }) => (
  <>
    {!eventInThePast(event) && (
      <Has perm={'event.signup.trainer'}>
        <CoachAnswerCard event={event} />
      </Has>
    )}
    <Card>
      <CardContent>
        <AttendanceSummary event={event} attendance={attendance} showAnswerWindow={false} />
      </CardContent>
    </Card>
  </>
);

const CreateConstellationsButton = ({ event, attendance }: { event: EventsUserView; attendance: FullAttendance[] }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const players = attendance.filter((entry) => entry.state === 'Attending').map((entry) => entry.user);

  return (
    <Has perm={'event.create.constellations'}>
      <Button className={'w-full'} onClick={() => dialogs.open(ConstellationCreationDialog, { users: players, event })}>
        <Volleyball />
        {t('events.information.createConstellations')}
      </Button>
    </Has>
  );
};

const AdminInformation = ({ event }: { event: EventsUserView }) => {
  const { t } = useTranslation();
  return (
    <Card className="pt-0">
      <CardHeader className="border-b !py-2">
        <div className="flex justify-between items-center !p-0">
          <CardTitle className="text-lg flex items-center">{t('events.information.adminInformation')}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="text-sm space-y-2 text-foreground/90">
        <div>
          <h4 className="font-semibold text-foreground">Key</h4>
          <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">{event.key}</p>
        </div>

        <Separator />
      </CardContent>
    </Card>
  );
};

export default EventInformation;
