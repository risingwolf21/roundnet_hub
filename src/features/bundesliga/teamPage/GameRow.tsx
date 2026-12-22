import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import type { TeamGame } from '../teamView';
import { RESULT_BADGE } from './resultBadge';

/** One game as a small scoreboard: our pair over theirs, with the points of each set. */
export const GameRow = ({ game }: { game: TeamGame }) => {
  const { t } = useTranslation();
  return (
    <li
      className={cn('flex flex-col gap-0.5 rounded-md px-2 py-1.5', game.mine ? 'bg-primary/10' : 'bg-muted/40')}
      aria-label={t('bundesliga.team.gameLabel', {
        discipline: game.discipline ?? '',
        ours: game.ours ?? '',
        theirs: game.theirs ?? '',
        sets: game.sets.map(([ourPoints, theirPoints]) => `${ourPoints}:${theirPoints}`).join(', '),
      })}
    >
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="flex-1">{game.discipline}</span>
        {game.mine && <Badge variant="info">{t('bundesliga.team.myGame')}</Badge>}
        <Badge variant={RESULT_BADGE[game.result]}>{t(`bundesliga.team.result.${game.result}`)}</Badge>
      </div>
      <PairLine
        name={game.ours}
        won={game.result === 'win'}
        sets={game.sets.map(([ourPoints, theirPoints]) => ({ points: ourPoints, won: ourPoints > theirPoints }))}
      />
      <PairLine
        name={game.theirs}
        won={game.result === 'loss'}
        sets={game.sets.map(([ourPoints, theirPoints]) => ({ points: theirPoints, won: theirPoints > ourPoints }))}
      />
    </li>
  );
};

/** One pair with its points per set; the winner and the sets it won are bold. */
const PairLine = ({
  name,
  won,
  sets,
}: {
  name: string | null;
  won: boolean;
  sets: { points: number; won: boolean }[];
}) => (
  <div className="flex items-center gap-2 text-sm">
    <span className={cn('min-w-0 flex-1 truncate', won && 'font-semibold')}>{name}</span>
    {sets.map((set, index) => (
      <span
        // A set's number is its identity (two sets can both end 17:15).
        // eslint-disable-next-line @eslint-react/no-array-index-key
        key={index}
        className={cn('w-6 text-right tabular-nums', set.won ? 'font-semibold' : 'text-muted-foreground')}
      >
        {set.points}
      </span>
    ))}
  </div>
);
