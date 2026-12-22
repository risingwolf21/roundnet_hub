import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useBundesligaSeason } from '@/features/bundesliga/useBundesliga';
import { CircleCheck, RefreshCw, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';
import { RunProgress, TopicCard } from './refresh/RefreshParts';
import { SeasonCard } from './refresh/SeasonCard';
import { type BundesligaRun, type LeagueOutcome, useBundesligaRun } from './refresh/useBundesligaRun';

// Roughly what one league takes with rosters and, the first time, all its games (~100 playerzone requests).
const SECONDS_PER_LEAGUE = 60;
/** Used for the time estimate as long as the season's leagues are not known. */
const USUAL_LEAGUES = 4;

type Season = NonNullable<ReturnType<typeof useBundesligaSeason>['data']>;

/** Admin tool: set the Bundesliga season and reload its leagues from playerzone. */
const BundesligaAdminScreen = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const season = useBundesligaSeason();
  const leagues = season.data?.leagues ?? [];
  // Lives here and not in a card, so that a run survives a failed reload of the season.
  const { run, start, stop } = useBundesligaRun(leagues.length);

  const content = () => {
    if (season.isLoading) return <ListSkeleton rows={2} />;
    if (season.isError) {
      return (
        <ListError
          title={t('admin.bundesliga.loadErrorTitle')}
          description={t('admin.bundesliga.loadErrorDescription')}
          retryLabel={t('common.retry')}
          onRetry={() => season.refetch()}
        />
      );
    }
    return (
      <>
        <SeasonCard season={season.data} locked={!!run?.running} />
        {leagues.length > 0 && <LeaguesCard leagues={leagues} />}
        <ReloadCard hasSeason={!!season.data} leagueCount={leagues.length} run={run} onStart={start} onStop={stop} />
        {run && !run.running && run.done.length > 0 && <RunResult run={run} />}
      </>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <AppBar title={t('admin.bundesliga.title')} primaryAction="back" user={user} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-4 pb-safe-bottom">{content()}</main>
    </div>
  );
};

const LeaguesCard = ({ leagues }: { leagues: Season['leagues'] }) => {
  const { t, i18n } = useTranslation();
  const dateTime = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <div className="text-sm font-semibold">{t('admin.bundesliga.leagues', { count: leagues.length })}</div>
      {leagues.map((league) => (
        <Item key={league.id} variant="outline" size="sm">
          <ItemContent>
            <ItemTitle>{league.name}</ItemTitle>
            <ItemDescription>
              {league.refreshed_at
                ? t('admin.bundesliga.refreshedAt', { date: dateTime.format(new Date(league.refreshed_at)) })
                : t('admin.bundesliga.neverRefreshed')}
            </ItemDescription>
          </ItemContent>
          {league.refresh_error && <Badge variant="error">{t('admin.bundesliga.lastFailed')}</Badge>}
        </Item>
      ))}
    </section>
  );
};

const ReloadCard = ({
  hasSeason,
  leagueCount,
  run,
  onStart,
  onStop,
}: {
  hasSeason: boolean;
  leagueCount: number;
  run: BundesligaRun | null;
  onStart: () => void;
  onStop: () => void;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const minutes = Math.max(1, Math.ceil(((leagueCount || USUAL_LEAGUES) * SECONDS_PER_LEAGUE) / 60));

  const askAndStart = async () => {
    const confirmed = await dialogs.confirm(t('admin.bundesliga.confirm', { minutes }), {
      okText: t('admin.bundesliga.start'),
      cancelText: t('common.cancel'),
    });
    if (confirmed) onStart();
  };

  return (
    <TopicCard icon={RefreshCw} title={t('admin.bundesliga.reloadAll')}>
      {run?.running ? (
        <RunProgress texts="admin.bundesliga" done={run.done.length} total={run.total} onStop={onStop}>
          {t('admin.bundesliga.progress', { done: run.done.length, total: run.total })}
          {run.current ? ` · ${run.current}` : ''}
        </RunProgress>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{t('admin.bundesliga.reloadHint', { minutes })}</p>
          <Button className="w-full" disabled={!hasSeason} onClick={askAndStart}>
            <RefreshCw />
            {t('admin.bundesliga.start')}
          </Button>
        </>
      )}
    </TopicCard>
  );
};

/** What the last run did, league by league. */
const RunResult = ({ run }: { run: BundesligaRun }) => {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      {run.stopped && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertDescription>
            {t('admin.bundesliga.stopped', { done: run.done.length, total: run.total })}
          </AlertDescription>
        </Alert>
      )}
      {run.done.map((outcome) => (
        <OutcomeRow key={outcome.id} outcome={outcome} />
      ))}
    </section>
  );
};

const OutcomeRow = ({ outcome }: { outcome: LeagueOutcome }) => {
  const { t } = useTranslation();
  return (
    <Item variant="outline" size="sm">
      {outcome.ok ? (
        <CircleCheck className="size-4 shrink-0 text-success" />
      ) : (
        <TriangleAlert className="size-4 shrink-0 text-destructive" />
      )}
      <ItemContent>
        <ItemTitle>{outcome.name}</ItemTitle>
        <ItemDescription className="line-clamp-2">
          {outcome.ok
            ? t('admin.bundesliga.result', {
                teams: outcome.result.teams,
                players: outcome.result.players ?? 0,
                played: outcome.result.played,
                encounters: outcome.result.encounters,
                games: outcome.games,
              })
            : outcome.error}
        </ItemDescription>
      </ItemContent>
    </Item>
  );
};

export default BundesligaAdminScreen;
