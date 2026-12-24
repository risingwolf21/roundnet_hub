import { AppBar } from '@/components/ui/appbar';
import { Spinner } from '@/components/ui/spinner';
import { useGrants } from '@/features/auth/GrantsContext';
import { useTranslation } from 'react-i18next';
import { GamesPerPlayerCard } from './planner/GamesPerPlayerCard';
import { LineupTabs } from './planner/LineupTabs';
import { PublishLineupCard } from './planner/PublishLineupCard';
import { SetupCard } from './planner/SetupCard';
import { SquadCard } from './planner/SquadCard';
import { usePlanner, type Planner } from './planner/usePlanner';

/**
 * Plans my team's lineups for a Bundesliga match day, from top to bottom: league and opponents, who is
 * there, games per player, one lineup per opponent, and publishing it for the team.
 * `usePlanner` holds the data and actions, `lineup.ts` the rules, `planner/` one file per card.
 */
const BundesligaPlannerPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const planner = usePlanner();
  const { squad, presentPlayers, encounters } = planner;

  return (
    <div className="flex flex-col min-h-screen">
      <AppBar title={t('bundesliga.plannerTitle')} user={user} primaryAction="back" />

      <main className="flex-1 pb-safe-bottom px-4 pt-3 flex flex-col gap-4 max-w-2xl w-full mx-auto">
        <SetupCard planner={planner} />
        {planner.rostersLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> {t('bundesliga.loadingSquads')}
          </div>
        )}
        {squad.length > 0 && <SquadCard planner={planner} />}
        {presentPlayers.length > 0 && encounters.length > 0 && <Lineups planner={planner} />}
        {!planner.isLoading && !planner.isError && presentPlayers.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-8">{t('bundesliga.chooseLeagueAndTeam')}</p>
        )}
      </main>
    </div>
  );
};

const Lineups = ({ planner }: { planner: Planner }) => {
  const { encounters, leagueDbId, ownTeamId } = planner;
  return (
    <>
      <GamesPerPlayerCard planner={planner} />
      <LineupTabs planner={planner} />
      {leagueDbId && ownTeamId && (
        <PublishLineupCard
          leagueId={leagueDbId}
          groupId={planner.groupId}
          teamId={ownTeamId}
          lineups={Object.fromEntries(encounters.map(({ opponentTeamId, lineup }) => [opponentTeamId, lineup]))}
          hasErrors={planner.faultyEncounterCount > 0}
        />
      )}
    </>
  );
};

export default BundesligaPlannerPage;
