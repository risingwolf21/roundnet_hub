import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TeamLogo } from '../components/TeamLogo';
import type { TeamEncounter } from '../teamView';
import { GameRow } from './GameRow';
import { RESULT_BADGE } from './resultBadge';

/** One opponent of a match day with the result; opens to the single games once they are known. */
export const EncounterRow = ({ encounter }: { encounter: TeamEncounter }) => {
  const { t } = useTranslation();
  if (encounter.games.length === 0) return <EncounterSummary encounter={encounter} />;
  return (
    <Collapsible>
      <CollapsibleTrigger
        className="group w-full rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t('bundesliga.team.showGames', { opponent: encounter.opponent.name })}
      >
        <EncounterSummary encounter={encounter} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="flex flex-col gap-1 pb-2">
          {encounter.games.map((game) => (
            <GameRow key={game.id} game={game} />
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
};

const EncounterSummary = ({ encounter }: { encounter: TeamEncounter }) => {
  const { t } = useTranslation();
  const { opponent, boards, sets, result, games } = encounter;
  const myGameCount = games.filter((game) => game.mine).length;
  return (
    <div className="flex min-h-11 items-center gap-3">
      <TeamLogo
        name={opponent.name}
        logoUrl={opponent.logo_url}
        className="size-7 shrink-0"
        letterClassName="text-xs"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{opponent.name}</div>
        {sets && (
          <div className="text-xs text-muted-foreground tabular-nums">
            {t('bundesliga.team.sets', { ours: sets[0], theirs: sets[1] })}
          </div>
        )}
        {myGameCount > 0 && (
          <div className="text-xs text-primary">{t('bundesliga.team.myGames', { count: myGameCount })}</div>
        )}
      </div>
      {boards && (
        <span className="text-sm font-semibold tabular-nums">
          {boards[0]}:{boards[1]}
        </span>
      )}
      <Badge variant={RESULT_BADGE[result]} className="shrink-0">
        {t(`bundesliga.team.result.${result}`)}
      </Badge>
      {games.length > 0 && (
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180" />
      )}
    </div>
  );
};
