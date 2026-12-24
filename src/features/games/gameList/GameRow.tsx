import { sideBar, SideBarTone } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Item } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import { Lock, TriangleAlert, Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GameArrow } from '../RankingParts';
import { SetScore, winnerOf } from '../setScores';
import { ListedGame } from './listedGames';

/** A match in the list: teams, set scores and what is special about it. */
export const GameRow = ({ game, selected, onClick }: { game: ListedGame; selected: boolean; onClick: () => void }) => (
  <Item
    variant="outline"
    aria-current={selected || undefined}
    className={cn(sideBar(rowTone(game)), selected && 'bg-primary/5 ring-1 ring-primary/40')}
    onClick={onClick}
  >
    <div className="flex w-full flex-col gap-2 py-1">
      <div className="flex items-stretch gap-3">
        <Teams game={game} />
        {game.sets.length > 0 && <Scores sets={game.sets} />}
      </div>
      <GameBadges game={game} />
    </div>
  </Item>
);

const rowTone = ({ sets, mySide, missingScores }: ListedGame): SideBarTone => {
  if (missingScores) return 'warning';
  const winner = winnerOf(sets);
  if (!mySide || !winner) return 'neutral';
  return winner === mySide ? 'success' : 'error';
};

const Teams = ({ game: { match, sets, mySide } }: { game: ListedGame }) => {
  const { t } = useTranslation();
  const winner = winnerOf(sets);
  const teams = [
    { side: 'a', name: match.team_a_name },
    { side: 'b', name: match.team_b_name },
  ];

  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
      {teams.map(({ side, name }) => (
        <div
          key={side}
          className={cn(
            'flex items-center gap-1.5 truncate',
            winner === side && 'font-bold',
            winner && winner !== side && 'text-muted-foreground'
          )}
        >
          {winner === side && <Trophy className="size-3.5 shrink-0 text-warning" />}
          <span className="truncate">{name}</span>
          {mySide === side && (
            <Badge variant="secondary" className="shrink-0">
              {t('games.list.you')}
            </Badge>
          )}
        </div>
      ))}
    </div>
  );
};

const Scores = ({ sets }: { sets: SetScore[] }) => (
  <div className="flex shrink-0 items-center gap-3 tabular-nums">
    {sets.map((set, index) => (
      <div key={index} className="flex flex-col items-center gap-0.5 text-center">
        <span className={set.aWon ? 'font-bold' : 'text-muted-foreground'}>{set.a}</span>
        <span className={set.aWon ? 'text-muted-foreground' : 'font-bold'}>{set.b}</span>
      </div>
    ))}
  </div>
);

const GameBadges = ({ game: { match, sets, mySide, missingScores } }: { game: ListedGame }) => {
  const { t } = useTranslation();
  const myDirection = mySide === 'a' ? match.direction_a : match.direction_b;
  // What the match did to the own ranking.
  const showDirection = mySide !== null && match.rated && sets.length > 0 && myDirection != null;

  if (!missingScores && match.rated && match.is_public && !showDirection) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {missingScores && (
        <Badge variant="warning">
          <TriangleAlert />
          {t('games.list.enterScores')}
        </Badge>
      )}
      {!match.rated && <Badge variant="outline">{t('games.list.unrated')}</Badge>}
      {!match.is_public && (
        <Badge variant="outline">
          <Lock />
          {t('games.list.private')}
        </Badge>
      )}
      {showDirection && <GameArrow value={myDirection} />}
    </div>
  );
};
