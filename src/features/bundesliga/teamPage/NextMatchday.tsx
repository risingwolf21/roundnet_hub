import { sideBar } from '@/components/list/ListParts';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TeamMatchday } from '../teamView';
import { MatchdayMeta } from './MatchdayMeta';

/** The next match day: when, where and against whom. `children` is the captain's lineup, once published. */
export const NextMatchday = ({ matchday, children }: { matchday: TeamMatchday; children?: ReactNode }) => {
  const { t } = useTranslation();
  const opponentNames = matchday.encounters.map((encounter) => encounter.opponent.name).join(', ');
  return (
    <section className={cn('flex flex-col gap-2 rounded-xl border bg-card p-4', sideBar('info'))}>
      <div className="text-sm font-semibold">{t('bundesliga.team.next', { number: matchday.number })}</div>
      <MatchdayMeta group={matchday.group} />
      <div className="text-xs text-muted-foreground">{t('bundesliga.team.opponents', { names: opponentNames })}</div>
      {children}
    </section>
  );
};
