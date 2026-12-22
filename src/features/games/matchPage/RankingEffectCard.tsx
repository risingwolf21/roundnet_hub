import { Badge } from '@/components/ui/badge';
import { useGrants } from '@/features/auth/GrantsContext';
import { useTranslation } from 'react-i18next';
import { GameArrow } from '../RankingParts';
import { isUser, Match, playerName, teamsOf } from './match';
import { MatchCard } from './MatchCard';
import { MatchPlayerAvatar } from './MatchPlayerAvatar';

/** Which way the match moved each player in the ranking. */
export const RankingEffectCard = ({ match }: { match: Match }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { teamA, teamB } = teamsOf(match);

  return (
    <MatchCard title={t('games.index')}>
      {match.elo_history.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('games.information.eloPending')}</p>
      )}
      <div className="flex flex-col divide-y">
        {[...teamA, ...teamB].map((matchPlayer, index) => {
          const playerId = matchPlayer.player?.player;
          const effect = match.elo_history.find((entry) => entry.user === playerId);
          return (
            <div key={playerId ?? index} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
              <MatchPlayerAvatar matchPlayer={matchPlayer} />
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="truncate font-medium">{playerName(matchPlayer)}</span>
                {isUser(matchPlayer, user.id) && <Badge variant="secondary">{t('games.list.you')}</Badge>}
              </div>
              {effect && <GameArrow value={effect.direction} />}
            </div>
          );
        })}
      </div>
    </MatchCard>
  );
};
