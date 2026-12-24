import { ListError, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { queryClient } from '@/lib/queryClient';
import { errorReason } from '@/lib/userError';
import {
  challengeKeys,
  useChallenge,
  useChallengeLeaderboard,
  useChallengeStatsForUser,
  useUpdateChallengeMutation,
} from '@/tanstack/challenge';
import { withProfiler } from '@sentry/react';
import { Edit } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import { ChallengeActivityList } from './ChallengeActivityList';
import { ChallengeLeaderboard } from './ChallengeLeaderboard';
import { hasEnded } from './challengeRuntime';
import { CreateOrUpdateChallengeDialog } from './dialogs/CreateOrUpdateChallengeDialog';
import { EnterPointsButton } from './information/EnterPointsButton';
import { OwnPoints } from './information/OwnPoints';
import { SummaryCard } from './information/SummaryCard';
import { ChallengeInformationSkeleton } from './skeleton/ChallengeInformationSkeleton';

type View = 'activity' | 'leaderboard';

/** One challenge: summary, my points, and below the latest entries or the leaderboard. */
const ChallengeInformation = ({ challengeId }: { challengeId: string }) => {
  const { data: challenge, isLoading, isError, refetch } = useChallenge(challengeId);
  // null until the user picks a tab: ended challenges open on the leaderboard. Kept here so that the picked
  // tab stays while the next challenge loads (wide screens show the list next to it).
  const [pickedView, setPickedView] = useState<View | null>(null);

  if (isLoading) return <ChallengeInformationSkeleton />;
  if (isError || !challenge) return <NotFound isError={isError} onRetry={refetch} />;
  return <ChallengePage challenge={challenge} pickedView={pickedView} onPickView={setPickedView} />;
};

const ChallengePage = ({
  challenge,
  pickedView,
  onPickView,
}: {
  challenge: Challenge;
  pickedView: View | null;
  onPickView: (view: View) => void;
}) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  // eslint-disable-next-line @eslint-react/naming-convention/use-state
  const [now] = useState(() => new Date());
  const { data: ownEntries = [] } = useChallengeStatsForUser(challenge.id, user);
  const { data: leaderboard = [], isLoading: isLeaderboardLoading } = useChallengeLeaderboard(challenge.id);

  const ended = hasEnded(challenge, now);
  const view = pickedView ?? (ended ? 'leaderboard' : 'activity');
  const reload = () => {
    queryClient.invalidateQueries({ queryKey: challengeKeys.challengeInformation(challenge.id) });
  };

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={challenge.name}
        user={user}
        actions={
          <Has perm="challenge.manage">
            <EditButton challenge={challenge} />
          </Has>
        }
      />
      <PullToRefresh onRefresh={reload}>
        <main className="flex-1 flex flex-col size-full pb-safe-bottom">
          <div
            className="flex flex-col gap-3 p-4"
            style={{ paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))' }}
          >
            <SummaryCard challenge={challenge} now={now} leaderboard={leaderboard} />
            <OwnPoints
              challenge={challenge}
              ended={ended}
              now={now}
              entries={ownEntries}
              leaderboard={leaderboard}
              isLeaderboardLoading={isLeaderboardLoading}
              userId={user.id}
            />
            <div className="sticky top-14 z-40 -mx-4 bg-background/95 px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/60">
              <SegmentedControl<View>
                value={view}
                onChange={onPickView}
                ariaLabel={t('challenge.info.view')}
                options={[
                  { value: 'activity', label: t('challenge.tabs.activity') },
                  { value: 'leaderboard', label: t('challenge.tabs.leaderboard') },
                ]}
              />
            </div>
            {view === 'activity' ? (
              <ChallengeActivityList challenge={challenge} user_challenge_stats={ownEntries} />
            ) : (
              <ChallengeLeaderboard
                challenge_points={leaderboard}
                isLoading={isLeaderboardLoading}
                currentUserId={user.id}
              />
            )}
          </div>
        </main>
      </PullToRefresh>
      {!ended && (
        <Has perm="challenges.stats.write">
          <EnterPointsButton challenge={challenge} entries={ownEntries} />
        </Has>
      )}
    </div>
  );
};

const EditButton = ({ challenge }: { challenge: Challenge }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const updateChallenge = useUpdateChallengeMutation();

  const edit = async () => {
    const changed = await dialogs.open(CreateOrUpdateChallengeDialog, { user, challenge });
    if (!changed) return;
    await updateChallenge.mutateAsync(
      { challenge: changed },
      {
        onSuccess: () => toast.success(t('challenge.updateSuccess')),
        onError: (error) => toast.error(t('challenge.updateError', { error: errorReason(error) })),
      }
    );
  };

  return (
    <Button variant="ghost" size="icon-lg" aria-label={t('challenge.dialog.titleUpdate')} onClick={edit}>
      <Edit />
    </Button>
  );
};

const NotFound = ({ isError, onRetry }: { isError: boolean; onRetry: () => void }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  return (
    <div>
      <AppBar
        title={t('challenge.info.notFoundTitle')}
        user={user}
        primaryAction="back"
        navigateBackPath="/challenges/list"
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <ListError
          title={t('challenge.info.notFoundTitle')}
          description={t(isError ? 'challenge.somethingWentWrong' : 'challenge.info.notFoundDescription')}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => onRetry()}
        />
      </main>
    </div>
  );
};

export default withProfiler(ChallengeInformation);
