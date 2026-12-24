import { Alert, AlertDescription } from '@/components/ui/alert';
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PlayerzoneRun } from './usePlayerzoneRun';

/** What the last run did, and the players that failed with the reason. */
export const PlayerzoneRunResult = ({ run }: { run: PlayerzoneRun }) => {
  const { t } = useTranslation();
  const hasProblem = run.error || run.failed.length > 0;
  const progress = { processed: run.processed, total: run.total };

  const summary = () => {
    if (run.error) return t('admin.playerzone.resultError', progress);
    if (run.stopped) return t('admin.playerzone.resultStopped', progress);
    return t('admin.playerzone.resultDone');
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <Alert variant={hasProblem ? 'warning' : 'success'}>
        {hasProblem ? <TriangleAlert /> : <CircleCheck />}
        <AlertDescription>{summary()}</AlertDescription>
      </Alert>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Count value={run.updated} label={t('admin.playerzone.updated')} />
        <Count value={run.unrated} label={t('admin.playerzone.unrated')} />
        <Count value={run.failed.length} label={t('admin.playerzone.failed')} />
      </div>
      {run.failed.length > 0 && (
        <div className="flex flex-col gap-2">
          {run.failed.map((player) => (
            <Item key={player.rg_id} variant="outline" size="sm">
              <ItemContent>
                <ItemTitle className="truncate">{player.name ?? player.rg_id}</ItemTitle>
                <ItemDescription>
                  {player.name ? `${player.rg_id} · ` : ''}
                  {t(`admin.playerzone.reasons.${player.reason}`)}
                </ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </div>
      )}
    </section>
  );
};

const Count = ({ value, label }: { value: number; label: string }) => (
  <div className="rounded-lg border p-2">
    <div className="text-lg font-semibold tabular-nums">{value}</div>
    <div className="text-xs text-muted-foreground">{label}</div>
  </div>
);
