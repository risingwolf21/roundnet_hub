import { PullToRefresh } from '@/components/PullToRefresh';
import { ShareButton } from '@/components/ShareButton';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsWide } from '@/hooks/use-mobile';
import { useMatch } from '@/tanstack/games';
import { SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { DeleteMatch } from './matchPage/DeleteMatch';
import { isUser, Match, teamsOf } from './matchPage/match';
import { RankingEffectCard } from './matchPage/RankingEffectCard';
import { ResultCard } from './matchPage/ResultCard';
import { SetsCard } from './matchPage/SetsCard';
import { useCanSeeRanking } from './rankingAccess';

/** /matches/:matchId. Its cards are in `matchPage/`, and `match.ts` there works out players and result. */
const MatchInformation = () => {
  const { matchId } = useParams();
  const { data: match, isLoading, refetch } = useMatch(matchId);

  return (
    <div>
      <MatchAppBar match={match} />
      {isLoading && <MatchSkeleton />}
      {!isLoading && !match && <MatchNotFound />}
      {!isLoading && match && (
        <main className="flex-1 size-full pb-safe-bottom">
          <PullToRefresh onRefresh={() => refetch()}>
            <MatchCards match={match} />
          </PullToRefresh>
        </main>
      )}
    </div>
  );
};

const MatchCards = ({ match }: { match: Match }) => {
  const { user, hasPerm } = useGrants();
  // The effect on the ranking follows the ranking rule (games.can_see_ranking).
  const canSeeRanking = useCanSeeRanking();

  const { teamA, teamB } = teamsOf(match);
  const hasPlayed = [...teamA, ...teamB].some((matchPlayer) => isUser(matchPlayer, user.id));
  const isGamesAdmin = hasPerm('games.admin');
  const canEditScores = isGamesAdmin || (hasPlayed && hasPerm('games.update.score'));
  // Same rule as the row-level policy: participants with `games.delete.own`, or `games.admin` for any game.
  const canDelete = isGamesAdmin || (hasPlayed && hasPerm('games.delete.own'));

  return (
    <div className="flex flex-col gap-3 p-4">
      <ResultCard match={match} />
      <SetsCard match={match} canEdit={canEditScores} />
      {canSeeRanking && (match.rated || match.elo_history.length > 0) && <RankingEffectCard match={match} />}
      {canDelete && <DeleteMatch matchId={match.id} />}
    </div>
  );
};

const MatchAppBar = ({ match }: { match?: Match | null }) => {
  const { t } = useTranslation();
  const isWide = useIsWide();
  const { user } = useGrants();
  const teams = match?.team_a_name && match.team_b_name ? `${match.team_a_name} – ${match.team_b_name}` : undefined;

  return (
    <AppBar
      className="!border-b !shadow-sm"
      title={t('games.information.title')}
      user={user}
      primaryAction={isWide ? null : 'back'}
      actions={match && <ShareButton title={t('games.information.title')} text={teams} />}
    />
  );
};

const MatchSkeleton = () => (
  <div className="flex flex-col gap-3 p-4">
    <Skeleton className="h-44 w-full rounded-xl" />
    <Skeleton className="h-28 w-full rounded-xl" />
    <Skeleton className="h-40 w-full rounded-xl" />
  </div>
);

const MatchNotFound = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{t('games.information.notFound')}</EmptyTitle>
        <EmptyDescription>{t('games.information.notFoundDescription')}</EmptyDescription>
      </EmptyHeader>
      <Button variant="outline" onClick={() => navigate('/matches')}>
        {t('games.information.backToList')}
      </Button>
    </Empty>
  );
};

export default MatchInformation;
