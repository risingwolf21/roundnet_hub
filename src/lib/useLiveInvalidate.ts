import { supabase } from '@/lib/supabase';
import { captureException } from '@sentry/react';
import { QueryKey, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId } from 'react';

/**
 * `allDeletes`: filtered DELETEs never arrive (needs replica identity full), so the table also listens to every
 * DELETE of the table. Every subscriber then receives the deleted primary keys, so only use it where those keys
 * reveal nothing (plain ids).
 */
export type LiveTable = { schema?: 'public' | 'games'; table: string; filter?: string; allDeletes?: boolean };

/** Realtime accepts at most 100 values in an `in` filter. */
export const MAX_IN_FILTER_VALUES = 100;

/** Live updates for the sets (scores) of the given matches only; none when there are no matches. */
export const liveSetsOf = (matchIds: string[]): LiveTable[] =>
  matchIds.length === 0
    ? []
    : [
        {
          schema: 'games',
          table: 'sets',
          filter: `match=in.(${matchIds.slice(0, MAX_IN_FILTER_VALUES).join(',')})`,
          allDeletes: true,
        },
      ];

/**
 * Keeps queries live: any change to the given tables (Supabase Realtime, Postgres Changes) invalidates
 * the given query keys, so they refetch in the background. Payloads are never rendered, because
 * Realtime skips RLS on DELETE and sends only the primary key there.
 *
 * - Filtered DELETEs never arrive; see `allDeletes`.
 * - Events missed while the socket was down are not replayed: every re-subscribe reloads.
 * - A channel the server refuses (join error before it ever subscribed, or the Postgres Changes part
 *   failing, e.g. table missing from the publication) is reported to Sentry once. Timeouts, socket errors,
 *   later drops (offline, background) and a token that expired while the app slept are normal and only
 *   reconnect.
 * The tables must be in the `supabase_realtime` publication (see migration 20261219110000_realtime_publication).
 */
export function useLiveInvalidate(name: string, tables: LiveTable[], queryKeys: QueryKey[], enabled = true) {
  const qc = useQueryClient();
  const id = useId();
  const tablesKey = JSON.stringify(tables);
  const keysKey = JSON.stringify(queryKeys);

  useEffect(() => {
    if (!enabled) return;
    const keys = JSON.parse(keysKey) as QueryKey[];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const invalidate = () => {
      clearTimeout(timer);
      timer = setTimeout(() => keys.forEach((queryKey) => qc.invalidateQueries({ queryKey })), 150);
    };

    const channel = supabase.channel(`live:${name}:${id}`);
    for (const { schema = 'public', table, filter, allDeletes } of JSON.parse(tablesKey) as LiveTable[]) {
      channel.on('postgres_changes', { event: '*', schema, table, ...(filter ? { filter } : {}) }, invalidate);
      if (filter && allDeletes) channel.on('postgres_changes', { event: 'DELETE', schema, table }, invalidate);
    }

    let subscribedBefore = false;
    let reported = false;
    const report = (err: unknown) => {
      if (reported) return;
      reported = true;
      captureException(err, { tags: { realtime_channel: name } });
    };
    // The join can succeed while the Postgres Changes part fails; the server says so in a system message.
    channel.on('system', {}, (payload: { extension?: string; status?: string; message?: string }) => {
      if (payload.extension === 'postgres_changes' && payload.status === 'error') {
        report(new Error(`Realtime postgres_changes error (${name}): ${payload.message}`));
      }
    });
    channel.subscribe((status, err) => {
      if (status === 'SUBSCRIBED') {
        if (subscribedBefore) invalidate();
        subscribedBefore = true;
      } else if (
        status === 'CHANNEL_ERROR' &&
        !subscribedBefore &&
        err &&
        !isConnectionLoss(err) &&
        !isExpiredToken(err)
      ) {
        // Only a server refusal needs a fix; a failed socket (offline) or a stale token just reconnects.
        report(err);
      }
    });

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [enabled, name, id, tablesKey, keysKey, qc]);
}

/** What realtime-js reports for a failed, closed or silent WebSocket (its normalizeChannelError and heartbeat). */
const isConnectionLoss = (error: Error) => /^(socket closed: |channel error: |heartbeat timeout)/.test(error.message);

/**
 * The join went out with an access token that expired while the app slept. The auth refresh then hands realtime
 * a new token (supabase-js setAuth on TOKEN_REFRESHED) and the rejoin uses it.
 */
const isExpiredToken = (error: Error) => /^InvalidJWTToken: Token has expired/.test(error.message);
