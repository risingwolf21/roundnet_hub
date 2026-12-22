import { cn } from '@/lib/utils';
import { Trophy } from 'lucide-react';
import { FormArrow, TierBadge } from '../RankingParts';
import { RankingEntry } from './ranking';
import { RankingAvatar } from './RankingAvatar';

// Gold, silver, bronze.
const MEDAL_CLASSES = ['bg-warning/20 text-warning-900', 'bg-muted text-foreground', 'bg-error/10 text-error-900'];

/** The first three players, with the winner in the middle. */
export const Podium = ({
  entries: [first, second, third],
  onOpen,
}: {
  entries: RankingEntry[];
  onOpen: (entry: RankingEntry) => void;
}) => (
  <div className="grid grid-cols-3 items-end gap-2">
    {[second, first, third].map((entry) => (
      <PodiumPlace key={entry.player_id} entry={entry} onClick={() => onOpen(entry)} />
    ))}
  </div>
);

const PodiumPlace = ({ entry, onClick }: { entry: RankingEntry; onClick: () => void }) => {
  // Players with the same index share a position, so a place can appear twice.
  const place = Math.min(entry.position ?? 1, MEDAL_CLASSES.length);
  const isFirst = place === 1;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${entry.position}. ${entry.name}`}
      className={cn(
        'flex min-w-0 flex-col items-center gap-1 rounded-xl border bg-card px-2 pb-3 pt-3 text-center transition-colors hover:bg-muted/50',
        isFirst && 'pb-5 pt-4'
      )}
    >
      <div className="relative">
        <RankingAvatar entry={entry} className={isFirst ? 'size-16' : 'size-12'} />
        <span
          className={cn(
            'absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-card text-xs font-bold',
            MEDAL_CLASSES[place - 1]
          )}
        >
          {isFirst ? <Trophy className="size-3.5" /> : entry.position}
        </span>
      </div>
      <span className="mt-1 w-full truncate text-sm font-semibold">{entry.name}</span>
      <span className="flex items-center gap-1">
        <TierBadge tier={entry.tier} />
        <FormArrow value={entry.form} />
      </span>
    </button>
  );
};
