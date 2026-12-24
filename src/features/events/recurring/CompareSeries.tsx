import { Button } from '@/components/ui/button';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ToggleRow } from '../dialogs/EventFormParts';
import { SeriesRow } from './seriesRows';

/** Switch for comparing a few series: pick them as chips, and the table shows only those. */
export const CompareSeries = ({
  rows,
  shownCount,
  comparing,
  onComparingChange,
  pickedIds,
  onPickedChange,
}: {
  rows: SeriesRow[];
  shownCount: number;
  comparing: boolean;
  onComparingChange: (comparing: boolean) => void;
  pickedIds: string[];
  onPickedChange: (pickedIds: string[]) => void;
}) => {
  const { t } = useTranslation();

  const togglePicked = (id: string) =>
    onPickedChange(pickedIds.includes(id) ? pickedIds.filter((pickedId) => pickedId !== id) : [...pickedIds, id]);

  return (
    <section className="rounded-xl border bg-card p-3">
      <ToggleRow
        id="recurring-compare"
        title={t('events.recurring.compare')}
        description={t('events.recurring.compareHint')}
        checked={comparing}
        onCheckedChange={(on) => {
          onComparingChange(on);
          if (!on) onPickedChange([]);
        }}
      >
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {rows.map((row) => (
              <SeriesChip
                key={row.id}
                row={row}
                picked={pickedIds.includes(row.id)}
                onClick={() => togglePicked(row.id)}
              />
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{t('events.recurring.compareCount', { count: shownCount, total: rows.length })}</span>
            {pickedIds.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => onPickedChange([])}>
                {t('events.recurring.compareReset')}
              </Button>
            )}
          </div>
        </div>
      </ToggleRow>
    </section>
  );
};

const SeriesChip = ({ row, picked, onClick }: { row: SeriesRow; picked: boolean; onClick: () => void }) => (
  <button
    type="button"
    aria-pressed={picked}
    onClick={onClick}
    className={cn(
      'flex h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm',
      picked ? 'border-primary bg-primary/10 font-medium' : 'bg-background text-muted-foreground'
    )}
  >
    {picked ? (
      <Check className="size-3.5 shrink-0 text-primary" />
    ) : (
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: visibleColor(row.group?.color) ?? 'var(--primary)' }}
      />
    )}
    <span className="truncate">{row.title}</span>
  </button>
);
