import { Badge } from '@/components/ui/badge';
import { Item } from '@/components/ui/item';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { FormArrow, TierBadge } from '../RankingParts';
import { isEntryOf, RankingEntry } from './ranking';
import { RankingAvatar } from './RankingAvatar';

/** A player below the podium; provisional players have no rank yet. */
export const RankingRow = ({ entry, onClick }: { entry: RankingEntry; onClick: () => void }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const isMe = isEntryOf(entry, user.id);

  return (
    <Item variant="outline" className={cn(isMe && 'border-primary/40 bg-primary/5')} onClick={onClick}>
      <div className="flex w-full items-center gap-3 py-0.5">
        {entry.ranked && (
          <span className="w-7 shrink-0 text-center text-base font-bold tabular-nums text-muted-foreground">
            {entry.position}
          </span>
        )}
        <RankingAvatar entry={entry} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-medium">{entry.name}</span>
            {isMe && (
              <Badge variant="secondary" className="shrink-0">
                {t('games.list.you')}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            {t('games.leaderboard.matches', { count: entry.matches_played ?? 0 })}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <TierBadge tier={entry.tier} />
          <FormArrow value={entry.form} />
        </div>
      </div>
    </Item>
  );
};
