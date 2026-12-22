import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { AlertTriangle, ArrowUpDown, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  combinedRgx,
  hasErrors,
  type LineupIssue,
  ORDERED_PAIRS,
  orderWrong,
  swapBoards,
  takenForBoard,
  toPlayerMap,
} from '../lineup';
import { type BoardDef, type BoardSeats, boardDef, type Lineup, type Player } from '../types';
import { SeatSelect } from './SeatSelect';

/** One board of our lineup: its two seats, their combined RGX, and what is wrong with them. */
export const BoardCard = ({
  board,
  players,
  lineup,
  issues,
  onChange,
}: {
  board: BoardDef;
  players: Player[];
  lineup: Lineup;
  /** The issues of this board only. */
  issues: LineupIssue[];
  onChange: (lineup: Lineup) => void;
}) => {
  const { t } = useTranslation();
  const seats = lineup[board.id];

  const setSeat = (seat: 0 | 1, playerId: string | null) => {
    const changed: BoardSeats = [...seats];
    changed[seat] = playerId;
    onChange({ ...lineup, [board.id]: changed });
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{board.label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-primary">{t('bundesliga.we')}</span>
            <Badge variant={hasErrors(issues) ? 'destructive' : 'secondary'}>
              RGX {combinedRgx(seats, toPlayerMap(players))}
            </Badge>
          </div>
          {([0, 1] as const).map((seat) => (
            <SeatSelect
              key={seat}
              playerId={seats[seat]}
              players={players}
              taken={takenForBoard(lineup, board.id, seat)}
              placeholder={seat === 0 ? t('bundesliga.player1') : t('bundesliga.player2')}
              onChange={(playerId) => setSeat(seat, playerId)}
            />
          ))}
          {issues.map((issue) => (
            <IssueLine key={issue.message} issue={issue} />
          ))}
          <SwapButton board={board} players={players} lineup={lineup} onChange={onChange} />
        </div>
      </CardContent>
    </Card>
  );
};

const IssueLine = ({ issue }: { issue: LineupIssue }) => {
  const isError = issue.level === 'error';
  const Icon = isError ? XCircle : AlertTriangle;
  return (
    <p
      className={cn(
        'flex items-start gap-1 text-xs',
        isError ? 'text-destructive' : 'text-amber-600 dark:text-amber-400'
      )}
    >
      <Icon className="size-3.5 mt-0.5 shrink-0" />
      {issue.message}
    </p>
  );
};

/** On Open 2 or Mixed 2 while it is stronger than board 1: exchanges the two pairs. */
const SwapButton = ({
  board,
  players,
  lineup,
  onChange,
}: {
  board: BoardDef;
  players: Player[];
  lineup: Lineup;
  onChange: (lineup: Lineup) => void;
}) => {
  const { t } = useTranslation();
  const pair = ORDERED_PAIRS.find(([, weakerBoard]) => weakerBoard === board.id);
  if (!pair) return null;
  const [board1, board2] = pair;
  if (!orderWrong(lineup, board1, board2, toPlayerMap(players))) return null;
  return (
    <Button size="sm" variant="outline" className="w-full" onClick={() => onChange(swapBoards(lineup, board1, board2))}>
      <ArrowUpDown />
      {t('bundesliga.swapBoards', { board1: boardDef(board1).label, board2: boardDef(board2).label })}
    </Button>
  );
};
