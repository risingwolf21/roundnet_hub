import { Badge } from '@/components/ui/badge';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { Lock, Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isUser, Match, MatchPlayer, playerName, resultOf, teamsOf } from './match';
import { MatchPlayerAvatar } from './MatchPlayerAvatar';

/** When the match was played, both teams, and the sets each of them won. */
export const ResultCard = ({ match }: { match: Match }) => {
  const { setsOfA, setsOfB, winner } = resultOf(match);
  const { teamA, teamB } = teamsOf(match);

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <DateAndBadges match={match} />
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <Team players={teamA} isWinner={winner === 'a'} />
        <div
          className="flex h-12 items-center gap-1.5 self-center pt-5 text-4xl font-black tabular-nums"
          aria-label={`${setsOfA} : ${setsOfB}`}
        >
          <span className={cn(winner === 'b' && 'text-muted-foreground')}>{setsOfA}</span>
          <span className="text-muted-foreground">:</span>
          <span className={cn(winner === 'a' && 'text-muted-foreground')}>{setsOfB}</span>
        </div>
        <Team players={teamB} isWinner={winner === 'b'} />
      </div>
    </section>
  );
};

const DateAndBadges = ({ match }: { match: Match }) => {
  const { t, i18n } = useTranslation();
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {match.created_at && (
        <span className="text-xs text-muted-foreground">{dateFormat.format(new Date(match.created_at))}</span>
      )}
      {!match.rated && <Badge variant="outline">{t('games.list.unrated')}</Badge>}
      {!match.is_public && (
        <Badge variant="outline">
          <Lock />
          {t('games.list.private')}
        </Badge>
      )}
    </div>
  );
};

const Team = ({ players, isWinner }: { players: MatchPlayer[]; isWinner: boolean }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const isMyTeam = players.some((matchPlayer) => isUser(matchPlayer, user.id));

  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      <div className="flex h-5 items-center gap-1.5">
        {isWinner && <Trophy className="size-4 text-warning" />}
        {isMyTeam && <Badge variant="secondary">{t('games.list.you')}</Badge>}
      </div>
      <div className="flex gap-2">
        {players.map((matchPlayer, index) => (
          <MatchPlayerAvatar
            key={matchPlayer.player?.player ?? index}
            matchPlayer={matchPlayer}
            className={cn('size-12 shadow-sm', isWinner && 'ring-2 ring-warning/60')}
          />
        ))}
      </div>
      <div className="flex w-full flex-col items-center">
        {players.map((matchPlayer, index) => (
          <span
            key={matchPlayer.player?.player ?? index}
            className={cn('w-full truncate text-center text-sm', isWinner ? 'font-bold' : 'font-medium')}
          >
            {playerName(matchPlayer)}
          </span>
        ))}
      </div>
    </div>
  );
};
