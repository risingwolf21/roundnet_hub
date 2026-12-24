import { sideBar, SideBarTone } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item } from '@/components/ui/item';
import { Spinner } from '@/components/ui/spinner';
import { DialogProps } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { usePlayerMatches } from '@/tanstack/games';
import { SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { GameArrow } from '../RankingParts';
import { parseSetScores, winnerOf } from '../setScores';

type GameHistoryDialogProps = {
  player_id: string;
  name: string;
  rank: string;
};

/** The matches of one player, opened from the leaderboard. */
export const GameHistoryDialog = ({
  payload: { player_id, name, rank },
  open,
  onClose,
}: DialogProps<GameHistoryDialogProps>) => {
  const { data: games = [], isFetching } = usePlayerMatches(player_id);
  const navigate = useNavigate();

  const openMatch = (matchId: string | null) => {
    onClose();
    navigate(`/matches/${matchId}`);
  };

  return (
    <Dialog modal open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent variant="default" className="p-0 pb-4 flex flex-col max-h-[70dvh]">
        <DialogHeader className="p-4 pb-0">
          <DialogTitle className="flex gap-2 items-center">
            {name}
            <Badge>{rank}</Badge>
          </DialogTitle>
        </DialogHeader>
        <div className="no-scrollbar overflow-y-auto px-4 flex flex-col gap-4">
          {isFetching && <Spinner />}
          {!isFetching && games.length === 0 && <NoGames />}
          {games.map((match) => (
            <PlayedGame
              key={match.match_id}
              match={match}
              playerId={player_id}
              onClick={() => openMatch(match.match_id)}
            />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};

const NoGames = () => {
  const { t } = useTranslation();
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{t('games.history.noGames')}</EmptyTitle>
        <EmptyDescription>{t('games.history.noGamesDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

// Green when team A (on top) won, not when the player did.
const WINNER_TONE: Record<'a' | 'b', SideBarTone> = { a: 'success', b: 'error' };

const PlayedGame = ({
  match,
  playerId,
  onClick,
}: {
  match: UserMatchesView;
  playerId: string;
  onClick: () => void;
}) => {
  const sets = parseSetScores(match.set_scores);
  const winner = winnerOf(sets);
  const playedInTeamA = [match.team_a_p1, match.team_a_p2].includes(playerId);
  const bold = (isBold: boolean) => cn('text-md', isBold && 'font-bold');

  return (
    <Item variant="outline" className={cn('p-1', sideBar(winner ? WINNER_TONE[winner] : 'neutral'))} onClick={onClick}>
      <div className="w-full flex flex-row justify-between gap-4 p-2">
        <div className="flex-1 min-w-0 ml-2 flex flex-row justify-between gap-2">
          <div className="flex-1">
            <div className={bold(winner === 'a')}>{match.team_a_name}</div>
            <div className={bold(winner === 'b')}>{match.team_b_name}</div>
          </div>
          <div className="flex-shrink flex flex-row h-full items-center">
            <GameArrow value={playedInTeamA ? match.direction_a : match.direction_b} />
          </div>
          <div className="flex-shrink flex flex-row h-full items-center gap-2">
            {sets.map((set, index) => (
              <div key={index}>
                <div className={bold(set.aWon)}>{set.a}</div>
                <div className={bold(!set.aWon)}>{set.b}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Item>
  );
};
