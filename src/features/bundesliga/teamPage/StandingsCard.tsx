import { cn } from '@/lib/utils';
import { Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BundesligaStanding, LeagueView } from '../repository';

const COLUMNS = 'grid grid-cols-[2rem_minmax(0,1fr)_4.5rem_3.5rem] gap-2 px-2';

/** The league table, with the shown team highlighted. */
export const StandingsCard = ({
  view,
  highlightTeamId,
  leagueName,
}: {
  view: LeagueView;
  highlightTeamId: string;
  leagueName: string;
}) => {
  const { t } = useTranslation();
  const title = t('bundesliga.team.table', { league: leagueName });
  const teamNames = new Map(view.teams.map((team) => [team.pz_team_id, team.name]));
  const rows = [...view.standings].sort((a, b) => a.position - b.position);
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Trophy className="size-4" />
        {title}
      </div>
      <div role="table" aria-label={title} className="flex flex-col text-sm">
        <div role="row" className={cn(COLUMNS, 'py-1 text-xs font-medium text-muted-foreground')}>
          <span role="columnheader">#</span>
          <span role="columnheader">{t('bundesliga.team.team')}</span>
          <span role="columnheader" className="text-right">
            {t('bundesliga.team.recordHeader')}
          </span>
          <span role="columnheader" className="text-right">
            {t('bundesliga.team.setsDiff')}
          </span>
        </div>
        {rows.map((standing) => (
          <StandingRow
            key={standing.pz_team_id}
            standing={standing}
            teamName={teamNames.get(standing.pz_team_id) ?? standing.pz_team_id}
            highlighted={standing.pz_team_id === highlightTeamId}
          />
        ))}
      </div>
    </section>
  );
};

const StandingRow = ({
  standing,
  teamName,
  highlighted,
}: {
  standing: BundesligaStanding;
  teamName: string;
  highlighted: boolean;
}) => {
  const setDifference = standing.sets_for - standing.sets_against;
  return (
    <div
      role="row"
      className={cn(
        COLUMNS,
        'items-center rounded-md py-1.5 tabular-nums',
        highlighted && 'bg-primary/10 font-semibold'
      )}
    >
      <span role="cell">{standing.position}</span>
      <span role="cell" className="truncate">
        {teamName}
      </span>
      <span role="cell" className="text-right">
        {standing.wins}-{standing.draws}-{standing.losses}
      </span>
      <span
        role="cell"
        className={cn('text-right', setDifference > 0 && 'text-success', setDifference < 0 && 'text-destructive')}
      >
        {setDifference > 0 ? `+${setDifference}` : setDifference}
      </span>
    </div>
  );
};
