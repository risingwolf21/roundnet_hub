import type { RefreshLeagueResult } from '@/features/bundesliga/repository';
import {
  invalidateBundesliga,
  useDiscoverBundesligaLeagues,
  useRefreshBundesligaGames,
  useRefreshBundesligaLeague,
} from '@/features/bundesliga/useBundesliga';
import { captureException } from '@sentry/react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

type League = { id: number; name: string };

export type LeagueOutcome = League &
  ({ ok: true; result: RefreshLeagueResult; games: number } | { ok: false; error: string });

export type BundesligaRun = {
  running: boolean;
  total: number;
  /** What is being loaded right now. */
  current: string | null;
  done: LeagueOutcome[];
  stopped: boolean;
};

/** Reloads the season league by league. A league that fails does not stop the others. */
export function useBundesligaRun(knownLeagues: number) {
  const { t } = useTranslation();
  const discover = useDiscoverBundesligaLeagues();
  const refreshLeague = useRefreshBundesligaLeague();
  const refreshGames = useRefreshBundesligaGames();
  const [run, setRun] = useState<BundesligaRun | null>(null);
  const stopRequested = useRef(false);

  /** The games come in calls of ~100 s each; repeats until none are pending. Returns how many were loaded. */
  const loadGames = async (league: League, showCurrent: (current: string) => void) => {
    let loaded = 0;
    while (!stopRequested.current) {
      const { fetched, pending } = await refreshGames.mutateAsync(league.id);
      loaded += fetched;
      if (pending > 0) showCurrent(t('admin.bundesliga.gamesPending', { name: league.name, count: pending }));
      // Nothing loaded: the same games would fail again, so don't repeat forever.
      if (pending === 0 || fetched === 0) break;
    }
    return loaded;
  };

  const loadLeague = async (league: League, showCurrent: (current: string) => void): Promise<LeagueOutcome> => {
    try {
      const result = await refreshLeague.mutateAsync(league.id);
      const games = await loadGames(league, showCurrent);
      return { ...league, ok: true, result, games };
    } catch (error) {
      reportError(error);
      return { ...league, ok: false, error: (error as Error).message };
    }
  };

  const start = async () => {
    stopRequested.current = false;
    let latest: BundesligaRun = { running: true, total: knownLeagues, current: null, done: [], stopped: false };
    const change = (changes: Partial<BundesligaRun>) => {
      latest = { ...latest, ...changes };
      setRun(latest);
    };

    change({});
    try {
      // Finds the season's leagues the first time.
      const { leagues } = await discover.mutateAsync();
      change({ total: leagues.length });
      for (const league of leagues) {
        if (stopRequested.current) break;
        change({ current: league.name });
        const outcome = await loadLeague(league, (current) => change({ current }));
        change({ done: [...latest.done, outcome] });
      }
      change({ running: false, current: null, stopped: stopRequested.current });
      const failed = latest.done.filter((outcome) => !outcome.ok).length;
      if (failed > 0) toast.error(t('admin.bundesliga.doneWithErrors', { count: failed }));
      else toast.success(t('admin.bundesliga.done', { count: latest.done.length }));
    } catch (error) {
      reportError(error);
      change({ running: false, current: null });
      toast.error((error as Error).message);
    } finally {
      invalidateBundesliga();
    }
  };

  /** Ends the run after the current server call. */
  const stop = () => {
    stopRequested.current = true;
  };

  return { run, start, stop };
}

const reportError = (error: unknown) =>
  captureException(error, { tags: { type: 'BundesligaRefresh', scope: 'bundesliga' } });
