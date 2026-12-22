import { sideBar } from '@/components/list/ListParts';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import type { TeamMatchday } from '../teamView';
import { EncounterRow } from './EncounterRow';
import { MatchdayMeta } from './MatchdayMeta';

/** One match day of the team: when and where, and each encounter with its result. */
export const MatchdayCard = ({ matchday }: { matchday: TeamMatchday }) => {
  const { t } = useTranslation();
  const { encounters, played } = matchday;
  const wins = encounters.filter((encounter) => encounter.result === 'win').length;
  return (
    <section className={cn('flex flex-col gap-2 rounded-xl border bg-card p-4', sideBar(matchdayTone(matchday, wins)))}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{t('bundesliga.team.matchday', { number: matchday.number })}</span>
        {played && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {t('bundesliga.team.won', { wins, count: encounters.length })}
          </span>
        )}
      </div>
      <MatchdayMeta group={matchday.group} />
      <div className="divide-y">
        {encounters.map((encounter) => (
          <EncounterRow key={encounter.gameId} encounter={encounter} />
        ))}
      </div>
    </section>
  );
};

/** Green when at least half of the encounters were won, red otherwise, grey while not played. */
const matchdayTone = (matchday: TeamMatchday, wins: number) => {
  if (!matchday.played) return 'neutral';
  return wins >= matchday.encounters.length / 2 ? 'success' : 'error';
};
