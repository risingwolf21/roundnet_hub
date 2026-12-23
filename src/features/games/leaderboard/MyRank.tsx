import { Item } from '@/components/ui/item';
import { useTranslation } from 'react-i18next';
import { FormArrow, TierBadge } from '../RankingParts';
import { RankingEntry } from './ranking';

export const MyRank = ({ entry, onClick }: { entry: RankingEntry; onClick: () => void }) => {
  const { t } = useTranslation();
  return (
    <Item variant="outline" className="border-primary/40 bg-primary/5" onClick={onClick}>
      <div className="flex w-full items-center gap-3">
        <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <span className="text-[10px] uppercase leading-none opacity-80">{t('games.leaderboard.rank')}</span>
          <span className="text-lg font-bold leading-tight">{entry.position}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{t('games.leaderboard.yourRank')}</div>
          <div className="text-xs text-muted-foreground">
            {t('games.ranking.ofRanked', { count: entry.ranked_count })}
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
