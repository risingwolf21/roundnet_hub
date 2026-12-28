import * as Sentry from 'sentry';
import { failReasonForStatus, parseLastRgIndex, parseProfile, playerIdFromRgId, PLAYERZONE } from './parse.ts';
import { initSentry, withSentry } from '../_shared/sentry.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { createAdminClient } from '../_shared/supabaseAdmin.ts';
import { isWorkerCall, notAWorkerCall } from '../_shared/worker.ts';
import { createClient } from 'supabase';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;

const supabase = createAdminClient();

initSentry(Sentry, [Sentry.supabaseIntegration({ supabaseClient: supabase })]);

class UpdatePlayerError extends Error {
  constructor(msg: string) {
    super(msg);

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

class ProfileParseError extends Error {
  constructor(msg: string) {
    super(msg);

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

class RgUrlFetchError extends Error {
  body: string;
  status: number;
  statusText: string;
  message: string;

  constructor(message: string, body: string, status: number, statusText: string) {
    super(message);
    this.message = message;
    this.body = body;
    this.status = status;
    this.statusText = statusText;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

// Refresh-all mode: players per call and pause between playerzone requests (to be gentle on playerzone).
const BATCH_SIZE = 20;
const PAUSE_MS = 250;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });

// Why one player could not be refreshed; the admin screen translates these.
type FailReason = 'invalid_rg_id' | 'not_found' | 'fetch_failed' | 'unreadable' | 'internal';
type FetchFailReason = Exclude<FailReason, 'internal'>;

type RefreshResult =
  | { ok: true; rgIndex: number | null }
  | { ok: false; status: number; reason: string; code: FetchFailReason };

/** Loads one player's playerzone profile and stores RG-Index, avatar and Pro status, or why that failed. */
async function refreshPlayer(player: string, rgId: string): Promise<RefreshResult> {
  const result = await fetchAndStore(player, rgId);
  if (!result.ok) {
    // Shown on the user's profile page so they can correct their RG ID.
    const { error } = await supabase
      .schema('games')
      .from('players')
      .update({ rg_fetch_error: result.code })
      .eq('player', player);
    if (error) throw error;
  }
  return result;
}

async function fetchAndStore(player: string, rgId: string): Promise<RefreshResult> {
  // RG ID → numeric player id. The URL is always built here, never taken from the input.
  const playerId = playerIdFromRgId(rgId);
  if (!playerId) {
    Sentry.captureMessage(`fetch-player-info: not an RG ID: ${rgId}`, 'warning');
    return { ok: false, status: 400, reason: 'Keine gültige RG-ID', code: 'invalid_rg_id' };
  }
  const response = await fetch(`${PLAYERZONE}/players/${playerId}`);
  if (!response.ok) {
    const code = failReasonForStatus(response.status);
    const body = await response.text();
    // A mistyped RG ID is the user's to fix (shown on their profile), not an error of ours.
    if (code !== 'not_found') {
      Sentry.captureException(
        new RgUrlFetchError('Could not fetch playerzone profile', body, response.status, response.statusText)
      );
    }
    return {
      ok: false,
      status: response.status,
      reason: `Playerzone antwortet mit ${response.status}`,
      code,
    };
  }
  const profile = parseProfile(await response.text());
  if (!profile) {
    // Playerzone changed its layout: keep what is stored instead of writing blanks or 0.
    Sentry.captureException(new ProfileParseError(`No player profile found on ${PLAYERZONE}/players/${playerId}`));
    return { ok: false, status: 502, reason: 'Playerzone-Profil konnte nicht gelesen werden', code: 'unreadable' };
  }
  // An unrated player (no RG-Index) is a normal result: stored as null and counted as `unrated` in refresh-all.

  const lastRgIndex = profile.rgIndex === null ? await findLastRgIndex(player, playerId) : null;

  // rg_id is the user's input and is not written here, so this update does not fire the rg_id trigger again.
  const { error } = await supabase
    .schema('games')
    .from('players')
    .update({
      rg_index: profile.rgIndex,
      ...(lastRgIndex && { last_rg_index: lastRgIndex }),
      rg_avatar_url: profile.avatarUrl,
      pro_status: profile.pro,
      rg_fetch_error: null,
    })
    .eq('player', player);
  if (error) throw error;

  return { ok: true, rgIndex: profile.rgIndex };
}

/**
 * RG resets the index after 18 months without a tournament. The database keeps the last one when it sees the
 * reset; for a reset before the player joined, it comes from Playerzone's history. A failure here never blocks
 * the profile refresh, the next one tries again.
 */
async function findLastRgIndex(player: string, playerId: string): Promise<number | null> {
  try {
    const { data, error } = await supabase
      .schema('games')
      .from('players')
      .select('gender, rg_index, last_rg_index')
      .eq('player', player)
      .single();
    if (error) throw error;
    if (data.last_rg_index || data.rg_index) return null;
    // The same ranking as the profile badge: 1 = open, 2 = women.
    const ranking = data.gender === 'w' ? 2 : 1;
    const response = await fetch(`${PLAYERZONE}/ranking/rg-rating/history?player_id=${playerId}&ranking_id=${ranking}`);
    if (!response.ok)
      throw new RgUrlFetchError(
        'Could not fetch playerzone history',
        await response.text(),
        response.status,
        response.statusText
      );
    return parseLastRgIndex((await response.json()).html);
  } catch (error) {
    Sentry.captureException(error);
    return null;
  }
}

/** Refresh-all needs `playerzone.refresh` (or `supabase.admin`), checked with the caller's own JWT. */
async function canRefreshAll(authHeader: string): Promise<boolean> {
  const caller = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });
  const [a, b] = await Promise.all([
    caller.rpc('authorize', { requested_permission: 'playerzone.refresh' }),
    caller.rpc('authorize', { requested_permission: 'supabase.admin' }),
  ]);
  return a.data === true || b.data === true;
}

/** One batch of the admin's "reload everyone": the client calls again with `next` until it is null. */
async function refreshBatch(offset: number) {
  const { data, count, error } = await supabase
    .schema('games')
    .from('players')
    .select('player, rg_id, display_name', { count: 'exact' })
    .not('rg_id', 'is', null)
    .order('player')
    .range(offset, offset + BATCH_SIZE - 1);
  if (error) throw error;

  const rows = data ?? [];
  let updated = 0;
  let unrated = 0;
  const failed: { rg_id: string; name: string | null; reason: FailReason }[] = [];
  for (const [i, row] of rows.entries()) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    try {
      const result = await refreshPlayer(row.player, row.rg_id!);
      if (result.ok) {
        updated++;
        if (result.rgIndex === null) unrated++;
      } else {
        failed.push({ rg_id: row.rg_id!, name: row.display_name, reason: result.code });
      }
    } catch (error) {
      Sentry.captureException(error);
      failed.push({ rg_id: row.rg_id!, name: row.display_name, reason: 'internal' });
    }
  }

  const total = count ?? 0;
  const processed = offset + rows.length;
  return { total, processed, updated, unrated, failed, next: rows.length > 0 && processed < total ? processed : null };
}

Deno.serve(
  withSentry(Sentry, async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    const payload = await req.json();
    try {
      if (payload.all === true) {
        if (!(await canRefreshAll(req.headers.get('Authorization') ?? ''))) {
          return json({ error: 'Keine Berechtigung (playerzone.refresh)' }, 403);
        }
        const offset = Number.isInteger(payload.offset) && payload.offset >= 0 ? payload.offset : 0;
        return json(await refreshBatch(offset));
      }

      // Single player, called by the rg_id trigger and the daily refresh. The rg_id is read from
      // the player's own row and never taken from the request.
      if (!(await isWorkerCall(req))) return notAWorkerCall();
      const { player } = payload;
      const { data: row, error: rowError } = player
        ? await supabase.schema('games').from('players').select('rg_id').eq('player', player).maybeSingle()
        : { data: null, error: null };
      if (rowError) throw rowError;
      if (!row?.rg_id) {
        return new Response(JSON.stringify({ error: 'Spieler mit rg_id nicht gefunden' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const result = await refreshPlayer(player, row.rg_id);
      if (!result.ok) {
        return new Response(JSON.stringify({ error: result.reason }), {
          status: result.status,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Successfully updated user with index ' + result.rgIndex, {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error: unknown) {
      Sentry.captureException(
        new UpdatePlayerError(
          JSON.stringify({
            error,
            payload,
          })
        )
      );
      return new Response(JSON.stringify({ error: 'Interner Serverfehler', details: JSON.stringify(error) }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  })
);
/* To invoke locally:

  1. Run `supabase start` (see: https://supabase.com/docs/reference/cli/supabase-start)
  2. Make an HTTP request:

  curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/fetch-player-info' \
    --header 'Authorization: Bearer REMOVED_KEY' \
    --header 'Content-Type: application/json' \
    --data '{"name":"Functions"}'

*/
