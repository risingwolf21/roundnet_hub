import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { AppBar } from '@/components/ui/appbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { usePlayerzoneStats } from '@/tanstack/player_data';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';
import { PlayerzoneRunResult } from './refresh/PlayerzoneRunResult';
import { RunProgress, TopicCard } from './refresh/RefreshParts';
import { usePlayerzoneRun } from './refresh/usePlayerzoneRun';
import { WomenGapCard } from './refresh/WomenGapCard';

// Roughly one playerzone request plus the pause between requests per player (see fetch-player-info).
const SECONDS_PER_PLAYER = 0.6;

/** Admin tool: reload RG-Index, avatar and Pro status of every player with an RG ID, batch by batch. */
const PlayerzoneRefreshScreen = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const stats = usePlayerzoneStats();
  const linkedPlayers = stats.data?.linked ?? 0;
  const { run, start, stop } = usePlayerzoneRun(linkedPlayers, () => stats.refetch());
  const minutes = Math.max(1, Math.ceil((linkedPlayers * SECONDS_PER_PLAYER) / 60));

  const askAndStart = async () => {
    const confirmed = await dialogs.confirm(t('admin.playerzone.confirm', { count: linkedPlayers, minutes }), {
      okText: t('admin.playerzone.start'),
      cancelText: t('common.cancel'),
    });
    if (confirmed) await start();
  };

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <AppBar title={t('admin.playerzone.title')} primaryAction="back" user={user} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-4 pb-safe-bottom">
        <LinkedPlayers stats={stats} />

        <TopicCard icon={RefreshCw} title={t('admin.playerzone.reloadAll')}>
          {run?.running ? (
            <RunProgress texts="admin.playerzone" done={run.processed} total={run.total} onStop={stop}>
              {t('admin.playerzone.progress', { processed: run.processed, total: run.total })}
            </RunProgress>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">{t('admin.playerzone.reloadAllHint', { minutes })}</p>
              <Button className="w-full" disabled={!stats.isSuccess || linkedPlayers === 0} onClick={askAndStart}>
                <RefreshCw />
                {t('admin.playerzone.start')}
              </Button>
            </>
          )}
        </TopicCard>

        <Has perm="games.admin">
          <WomenGapCard />
        </Has>

        {run && !run.running && <PlayerzoneRunResult run={run} />}
      </main>
    </div>
  );
};

/** How many players have an RG ID, and how many of them no index. */
const LinkedPlayers = ({ stats }: { stats: ReturnType<typeof usePlayerzoneStats> }) => {
  const { t } = useTranslation();
  if (stats.isLoading) return <ListSkeleton rows={1} />;
  if (stats.isError) {
    return (
      <ListError
        title={t('admin.playerzone.statsErrorTitle')}
        description={t('admin.playerzone.statsErrorDescription')}
        retryLabel={t('common.retry')}
        onRetry={() => stats.refetch()}
      />
    );
  }
  const { linked, withoutIndex } = stats.data!;
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">{t('admin.playerzone.linked', { count: linked })}</span>
        {withoutIndex > 0 && (
          <Badge variant="warning">{t('admin.playerzone.withoutIndex', { count: withoutIndex })}</Badge>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t('admin.playerzone.description')}</p>
    </section>
  );
};

export default PlayerzoneRefreshScreen;
