import { sideBar } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ClipboardList } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { TeamLogo } from '../components/TeamLogo';
import type { TeamOverview } from '../teamView';

/** The team with its rank and record, and the ways on to the planner and to other teams. */
export const TeamHeader = ({
  overview,
  leagueName,
  isMine,
  onOtherTeam,
}: {
  overview: TeamOverview;
  leagueName: string | undefined;
  isMine: boolean;
  onOtherTeam: () => void;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { team, standing, tableSize } = overview;
  return (
    <section
      className={cn('flex flex-col gap-3 rounded-xl border bg-card p-4', sideBar(isMine ? 'primary' : 'neutral'))}
    >
      <div className="flex items-center gap-3">
        <TeamLogo name={team.name} logoUrl={team.logo_url} className="size-12 shrink-0" letterClassName="text-xs" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">{team.name}</h1>
          <p className="text-sm text-muted-foreground">{leagueName}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {isMine && <Badge variant="info">{t('bundesliga.team.myTeam')}</Badge>}
        {standing && (
          <>
            <Badge variant="secondary">
              {t('bundesliga.team.rank', { position: standing.position, count: tableSize })}
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              {t('bundesliga.team.record', {
                wins: standing.wins,
                draws: standing.draws,
                losses: standing.losses,
              })}
            </Badge>
          </>
        )}
        {team.rgx_total !== null && (
          <span className="text-xs text-muted-foreground tabular-nums">RGX {team.rgx_total}</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="max-sm:flex-1" onClick={() => navigate('/bundesliga/planner')}>
          <ClipboardList />
          {t('bundesliga.team.planLineup')}
        </Button>
        <Button variant="outline" className="max-sm:flex-1" onClick={onOtherTeam}>
          {t('bundesliga.team.otherTeam')}
        </Button>
      </div>
    </section>
  );
};
