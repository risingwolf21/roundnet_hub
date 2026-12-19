import { supabase } from '@/lib/supabase';
import { captureException } from '@sentry/react';
import { QueryKey, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId } from 'react';

export type LiveTable = { schema?: 'public' | 'games'; table: string; filter?: string };

/**
 * Keeps queries live: any change to the given tables (Supabase Realtime, Postgres Changes) invalidates
 * the given query keys, so they refetch in the background. Payloads are never rendered, because
 * Realtime skips RLS on DELETE and sends only the primary key there.
 *
 * - Filtered DELETEs never arrive (needs replica identity full), so a filtered table also listens to
 *   all DELETEs of that table.
 * - Events missed while the socket was down are not replayed: every re-subscribe reloads.
 * - A channel that fails before it ever subscribed (e.g. table missing from the publication) is
 *   reported to Sentry; later drops (network, background) are normal and only reconnect.
 * The tables must be in the `supabase_realtime` publication (see migration 20261219100000_realtime_publication).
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
    for (const { schema = 'public', table, filter } of JSON.parse(tablesKey) as LiveTable[]) {
      channel.on('postgres_changes', { event: '*', schema, table, ...(filter ? { filter } : {}) }, invalidate);
      if (filter) channel.on('postgres_changes', { event: 'DELETE', schema, table }, invalidate);
    }

    let subscribedBefore = false;
    let reported = false;
    channel.subscribe((status, err) => {
      if (status === 'SUBSCRIBED') {
        if (subscribedBefore) invalidate();
        subscribedBefore = true;
      } else if (status === 'CHANNEL_ERROR' && !subscribedBefore && !reported) {
        reported = true;
        captureException(err ?? new Error(`Realtime channel error: ${name}`), { tags: { realtime_channel: name } });
      }
    });

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [enabled, name, id, tablesKey, keysKey, qc]);
}
