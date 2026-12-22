import type { PlayerzoneRefreshBatch } from '@/repository/PlayerDataRepository';
import { useRefreshPlayerzoneBatch } from '@/tanstack/player_data';
import { captureException } from '@sentry/react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

export type PlayerzoneRun = {
  running: boolean;
  total: number;
  processed: number;
  updated: number;
  unrated: number;
  failed: PlayerzoneRefreshBatch['failed'];
  stopped: boolean;
  error: boolean;
};

/** Reloads all players batch by batch, because one server call cannot take them all. */
export function usePlayerzoneRun(linkedPlayers: number, onEnd: () => void) {
  const { t } = useTranslation();
  const refreshBatch = useRefreshPlayerzoneBatch();
  const [run, setRun] = useState<PlayerzoneRun | null>(null);
  const stopRequested = useRef(false);

  const start = async () => {
    stopRequested.current = false;
    let current: PlayerzoneRun = {
      running: true,
      total: linkedPlayers,
      processed: 0,
      updated: 0,
      unrated: 0,
      failed: [],
      stopped: false,
      error: false,
    };
    const change = (changes: Partial<PlayerzoneRun>) => {
      current = { ...current, ...changes };
      setRun(current);
    };

    change({});
    try {
      let offset: number | null = 0;
      while (offset !== null && !stopRequested.current) {
        const batch = await refreshBatch.mutateAsync(offset);
        change({
          total: batch.total,
          processed: batch.processed,
          updated: current.updated + batch.updated,
          unrated: current.unrated + batch.unrated,
          failed: [...current.failed, ...batch.failed],
        });
        offset = batch.next;
      }
      change({ running: false, stopped: stopRequested.current });
      toast.success(t('admin.playerzone.done', { count: current.updated }));
    } catch (error) {
      captureException(error, { tags: { type: 'PlayerzoneRefresh', scope: 'games' } });
      change({ running: false, error: true });
      toast.error(t('admin.playerzone.error'));
    } finally {
      onEnd();
    }
  };

  /** Ends the run after the current batch. */
  const stop = () => {
    stopRequested.current = true;
  };

  return { run, start, stop };
}
