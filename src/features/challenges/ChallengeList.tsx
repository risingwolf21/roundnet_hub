import { ListError, ListSectionHeader, ListSkeleton } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { errorReason } from '@/lib/userError';
import { useChallengePodiums, useChallenges, useInsertChallengeMutation } from '@/tanstack/challenge';
import { withProfiler } from '@sentry/react';
import { Archive, Plus, Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import { CreateOrUpdateChallengeDialog } from './dialogs/CreateOrUpdateChallengeDialog';
import { ArchivedChallengeRow } from './list/ArchivedChallengeRow';
import { ChallengeRow } from './list/ChallengeRow';

/**
 * The active challenges and, below, the ended ones with their winners.
 * `selectedId` marks the challenge open next to the list on wide screens.
 */
const ChallengeListPage = ({ selectedId }: { selectedId?: string }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const active = useChallenges();
  const archived = useChallengePodiums();

  const challenges = active.data ?? [];
  const archive = archived.data ?? [];
  const isLoading = active.isLoading || archived.isLoading;
  const error = active.error ?? archived.error;
  const reload = () => Promise.all([active.refetch(), archived.refetch()]);
  const openChallenge = (id: string | null) => navigate(`/challenges/${id}`);

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('navigation.challenges')}
        user={user}
        actions={
          <Has perm="challenge.create">
            <CreateButton />
          </Has>
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={reload}>
          <div
            className="flex flex-col gap-2 p-2"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            {isLoading && <ListSkeleton rows={4} />}
            {!isLoading && error && (
              <ListError
                title={t('games.list.loadError')}
                description={error instanceof Error ? error.message : t('challenge.list.unknownError')}
                retryLabel={t('challenge.list.retry')}
                onRetry={reload}
              />
            )}
            {!isLoading && !error && challenges.length === 0 && <NoChallenges />}
            {!isLoading && !error && challenges.length > 0 && (
              <section className="flex flex-col gap-2">
                <ListSectionHeader title={t('challenge.list.active')} count={challenges.length} />
                {challenges.map((challenge) => (
                  <ChallengeRow
                    key={challenge.id}
                    challenge={challenge}
                    selected={challenge.id === selectedId}
                    onClick={() => openChallenge(challenge.id)}
                  />
                ))}
              </section>
            )}
            {!isLoading && !error && archive.length > 0 && (
              <section className="flex flex-col gap-2">
                <ListSectionHeader
                  icon={<Archive />}
                  title={t('challenge.list.archived')}
                  count={archive.length}
                  className="pt-4"
                />
                {archive.map((challenge) => (
                  <ArchivedChallengeRow
                    key={challenge.challenge_id}
                    challenge={challenge}
                    selected={challenge.challenge_id === selectedId}
                    onClick={() => openChallenge(challenge.challenge_id)}
                  />
                ))}
              </section>
            )}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

/** Creates a challenge and opens it. */
const CreateButton = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const insertChallenge = useInsertChallengeMutation();

  const create = async () => {
    const challenge = await dialogs.open(CreateOrUpdateChallengeDialog, { user });
    if (!challenge) return;
    await insertChallenge.mutateAsync(challenge, {
      onSuccess: (created) => {
        toast.success(t('challenge.createSuccess'));
        navigate('/challenges/' + created.id);
      },
      onError: (error) => toast.error(t('challenge.createError', { error: errorReason(error) })),
    });
  };

  return (
    <Button variant="ghost" size="icon-lg" aria-label={t('challenge.list.create')} onClick={create}>
      <Plus />
    </Button>
  );
};

const NoChallenges = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Trophy />
        </EmptyMedia>
        <EmptyTitle>{t('challenge.list.empty')}</EmptyTitle>
        <EmptyDescription>{t('challenge.list.emptyDescription')}</EmptyDescription>
        <Has perm="challenge.create">
          <EmptyDescription>{t('challenge.list.emptyAdminHint')}</EmptyDescription>
        </Has>
      </EmptyHeader>
    </Empty>
  );
};

export default withProfiler(ChallengeListPage);
