import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TeamLogo } from '../components/TeamLogo';
import type { PlannerTeam } from '../useBundesliga';
import { TeamSearch } from './TeamSearch';
import type { Planner } from './usePlanner';

/** What is planned: the league, my team and its opponents. */
export const SetupCard = ({ planner }: { planner: Planner }) => {
  const { t } = useTranslation();
  const { isLoading, isError, error } = planner;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{t('bundesliga.setup')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <LeagueSelect planner={planner} />
        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> {t('bundesliga.loadingTeams')}
          </div>
        )}
        {isError && (
          <p className="text-sm text-destructive">
            {t('bundesliga.leagueLoadError', { error: String((error as Error)?.message ?? error) })}
          </p>
        )}
        {!isLoading && !isError && <OwnTeamField planner={planner} />}
        {planner.ownTeamId && <OpponentsField planner={planner} />}
      </CardContent>
    </Card>
  );
};

const LeagueSelect = ({ planner }: { planner: Planner }) => {
  const { t } = useTranslation();
  const { leagueId, chooseLeague } = planner;
  // Until the leagues are loaded, the stored id stands in for the league's name.
  const leagues = planner.leagues.length > 0 ? planner.leagues : [{ id: leagueId, name: leagueId }];
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-muted-foreground">{t('bundesliga.league')}</label>
      <Select
        items={Object.fromEntries(leagues.map((league) => [league.id, league.name]))}
        value={leagueId}
        onValueChange={(id) => id && chooseLeague(id)}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder={t('bundesliga.selectLeague')} />
        </SelectTrigger>
        <SelectContent>
          {leagues.map((league) => (
            <SelectItem key={league.id} value={league.id}>
              {league.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

const OwnTeamField = ({ planner }: { planner: Planner }) => {
  const { t } = useTranslation();
  const { teams, ownTeam, chooseOwnTeam } = planner;
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs text-muted-foreground" htmlFor="bl-own-team">
        {t('bundesliga.myTeam')}
      </label>
      {ownTeam && <ChosenTeam team={ownTeam} />}
      <TeamSearch
        id="bl-own-team"
        teams={teams}
        placeholder={ownTeam ? t('bundesliga.search.otherTeam') : t('bundesliga.search.team')}
        onPick={chooseOwnTeam}
      />
    </div>
  );
};

const ChosenTeam = ({ team }: { team: PlannerTeam }) => (
  <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-primary/5 px-3 py-2 text-sm font-medium">
    <TeamLogo name={team.name} logoUrl={team.logoUrl} className="size-6 shrink-0" letterClassName="text-[10px]" />
    <span className="min-w-0 flex-1 truncate">{team.name}</span>
    {!!team.rgxTotal && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{team.rgxTotal}</span>}
  </div>
);

const OpponentsField = ({ planner }: { planner: Planner }) => {
  const { t } = useTranslation();
  const { teams, ownTeamId, encounters, toggleOpponent } = planner;
  const matchDay = planner.isManualMatchDay ? t('bundesliga.manual') : planner.matchDayName;
  const opponentIds = encounters.map((encounter) => encounter.opponentTeamId);
  const otherTeams = teams.filter((team) => team.teamId !== ownTeamId && !opponentIds.includes(team.teamId));
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs text-muted-foreground" htmlFor="bl-opponents">
        {t('bundesliga.opponents')} {matchDay ? `· ${matchDay}` : ''}
      </label>
      {encounters.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {encounters.map(({ opponent }) => (
            <Button
              key={opponent.id}
              size="sm"
              className="max-w-full"
              aria-label={t('bundesliga.search.remove', { name: opponent.name })}
              onClick={() => toggleOpponent(opponent.id)}
            >
              <span className="truncate">{opponent.name}</span>
              <X />
            </Button>
          ))}
        </div>
      )}
      <TeamSearch
        id="bl-opponents"
        teams={otherTeams}
        placeholder={t('bundesliga.search.opponent')}
        onPick={toggleOpponent}
      />
    </div>
  );
};
