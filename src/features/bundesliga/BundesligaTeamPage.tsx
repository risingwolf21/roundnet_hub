import { ListError, ListSectionHeader, ListSkeleton } from '@/components/list/ListParts';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useGrants } from '@/features/auth/GrantsContext';
import { CalendarDays, ClipboardList, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { PublishedLineup } from './teamPage/PublishedLineup';
import { MatchdayCard } from './teamPage/MatchdayCard';
import { NextMatchday } from './teamPage/NextMatchday';
import { StandingsCard } from './teamPage/StandingsCard';
import type { TeamChoice } from './teamPage/teamChoice';
import { TeamHeader } from './teamPage/TeamHeader';
import { TeamPicker } from './teamPage/TeamPicker';
import { useTeamPage } from './teamPage/useTeamPage';
import type { TeamMatchday, TeamOverview } from './teamView';

type TeamPageData = ReturnType<typeof useTeamPage>;

/**
 * The Bundesliga for a player: their team, its match days with results, and the league table.
 * `useTeamPage` finds the team and loads its data, `teamView.ts` turns the league's rows into what is
 * shown, and `teamPage/` holds one file per card.
 */
const BundesligaTeamPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const page = useTeamPage();
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <AppBar title={t('bundesliga.title')} user={user} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-4 pb-safe-bottom">
        <PageContent page={page} />
      </main>
    </div>
  );
};

const PageContent = ({ page }: { page: TeamPageData }) => {
  const { t } = useTranslation();
  if (page.isLoading) {
    return (
      <>
        <ListSkeleton rows={1} />
        <ListSkeleton rows={4} />
      </>
    );
  }
  if (page.isError) {
    return (
      <ListError
        title={t('bundesliga.team.errorTitle')}
        description={t('bundesliga.team.errorDescription')}
        retryLabel={t('common.retry')}
        onRetry={page.refetch}
      />
    );
  }
  if (page.leagues.length === 0) return <NoSeasonYet />;
  if (!page.overview) return <NoTeamFound page={page} />;
  return <TeamSeason page={page} overview={page.overview} />;
};

/** The found team: header, next match day, all match days, league table. */
const TeamSeason = ({ page, overview }: { page: TeamPageData; overview: TeamOverview }) => {
  const { league, view } = page;
  const [picking, setPicking] = useState(false);

  const choose = (choice: TeamChoice | null) => {
    page.choose(choice);
    setPicking(false);
  };

  return (
    <>
      <TeamHeader
        overview={overview}
        leagueName={league?.name}
        isMine={page.isMine}
        onOtherTeam={() => setPicking((isPicking) => !isPicking)}
      />
      {picking && (
        <TeamPicker
          leagues={page.leagues}
          shown={page.shown}
          onChoose={choose}
          onBackToMine={page.canGoBackToMine ? () => choose(null) : undefined}
        />
      )}
      {overview.next && (
        <NextMatchday matchday={overview.next}>
          {page.publishedLineup && (
            <PublishedLineup
              published={page.publishedLineup}
              opponents={overview.next.encounters.map((encounter) => encounter.opponent)}
              names={page.playerNames}
              myPlayerId={page.myPlayerId}
            />
          )}
        </NextMatchday>
      )}
      <AllMatchdays matchdays={overview.matchdays} />
      {view && view.standings.length > 0 && (
        <StandingsCard view={view} highlightTeamId={overview.team.pz_team_id} leagueName={league?.name ?? ''} />
      )}
      {league?.refreshed_at && <RefreshedAt iso={league.refreshed_at} />}
    </>
  );
};

const AllMatchdays = ({ matchdays }: { matchdays: TeamMatchday[] }) => {
  const { t } = useTranslation();
  return (
    <>
      <ListSectionHeader title={t('bundesliga.team.matchdays')} count={matchdays.length} icon={<CalendarDays />} />
      {matchdays.length === 0 && (
        <p className="px-2 text-sm text-muted-foreground">{t('bundesliga.team.noMatchdays')}</p>
      )}
      {matchdays.map((matchday) => (
        <MatchdayCard key={matchday.group.pz_group_id} matchday={matchday} />
      ))}
    </>
  );
};

/** How old the data is: it is loaded from the playerzone once a week. */
const RefreshedAt = ({ iso }: { iso: string }) => {
  const { t, i18n } = useTranslation();
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso)
  );
  return <p className="px-2 text-center text-xs text-muted-foreground">{t('bundesliga.team.asOf', { date })}</p>;
};

/** An admin has not loaded any league yet. */
const NoSeasonYet = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Trophy />
        </EmptyMedia>
        <EmptyTitle>{t('bundesliga.team.noDataTitle')}</EmptyTitle>
        <EmptyDescription>{t('bundesliga.team.noDataDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

/** The user is in no roster and has not picked a team: say why, and let them pick one. */
const NoTeamFound = ({ page }: { page: TeamPageData }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <>
      <section className="flex flex-col gap-1 rounded-xl border bg-card p-4">
        <div className="text-sm font-semibold">{t('bundesliga.team.notFoundTitle')}</div>
        <p className="text-xs text-muted-foreground">
          {page.myPlayerId
            ? t('bundesliga.team.notFoundWithId', { rgId: page.rgId })
            : t('bundesliga.team.notFoundNoId')}
        </p>
        <Button variant="outline" className="mt-2 w-full" onClick={() => navigate('/bundesliga/planner')}>
          <ClipboardList />
          {t('bundesliga.team.planLineup')}
        </Button>
      </section>
      <TeamPicker
        leagues={page.leagues}
        shown={page.shown}
        onChoose={page.choose}
        onBackToMine={page.canGoBackToMine ? () => page.choose(null) : undefined}
      />
    </>
  );
};

export default BundesligaTeamPage;
