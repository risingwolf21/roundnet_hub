// Loads the Deutsche Roundnet Liga from the Roundnet Germany playerzone into the bundesliga
// schema: the season's leagues, their teams and rosters, every match day with its groups and
// encounter results, and the league table. The app only reads those tables.
//
// This file answers the requests; `refresh.ts` does the work and writes the tables, `scrape.ts` walks
// the playerzone pages and `parse.ts` reads their HTML.
//
// Actions (POST JSON):
//   season        { link }      admin: set the season from a playerzone tournament link, find its leagues
//   discover      {}            admin: the active season's leagues (found on first use)
//   refreshLeague { leagueId }  admin: reload one league completely, rosters included
//   refreshGames  { leagueId }  admin: the single games of played encounters not stored yet, for
//                               about 100 s; answers how many encounters are still pending
//   nightly       {}            cron, every 5 min from Mon 00:00 UTC: one step in the background, either
//                               reload the next league not refreshed tonight (rosters stay) or else fetch
//                               new games of the first league that has some; one step per call because
//                               a call that does more runs out of CPU time
// "admin" = permission `bundesliga.admin` (or `supabase.admin`), checked with the caller's JWT.
import * as Sentry from 'sentry';
import { initSentry, withSentry } from '../_shared/sentry.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { isWorkerCall, notAWorkerCall } from '../_shared/worker.ts';
import { createClient } from 'supabase';
import { localized } from '../_shared/lang.ts';
import { tournamentSlug } from './parse.ts';
import { activateSeason, activeLeagues, nightly, refreshGames, refreshLeague } from './refresh.ts';

type Payload = Record<string, unknown>;

initSentry(Sentry);

// Supabase's edge runtime keeps a request's background work running after the response.
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

Deno.serve(
  withSentry(Sentry, async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    let payload: Payload = {};
    try {
      payload = await req.json();
    } catch {
      return json({ error: 'JSON-Body erforderlich' }, 400);
    }

    try {
      if (payload.action === 'nightly') return await startNightly(req);
      if (!(await isAdmin(req.headers.get('Authorization') ?? ''))) {
        return json(
          { error: localized(req, 'Keine Berechtigung (bundesliga.admin).', 'Not allowed (bundesliga.admin).') },
          403
        );
      }
      return await runAdminAction(req, payload);
    } catch (error) {
      Sentry.captureException(error);
      return json(
        { error: localized(req, 'Interner Serverfehler', 'Internal server error'), details: String(error) },
        500
      );
    }
  })
);

/** Cron: starts one step of the nightly refresh and answers before it is done. */
async function startNightly(req: Request): Promise<Response> {
  if (!(await isWorkerCall(req))) return notAWorkerCall();
  const work = nightly().catch((error) => Sentry.captureException(error));
  if (typeof EdgeRuntime !== 'undefined') {
    EdgeRuntime.waitUntil(work);
    return json({ started: true }, 202);
  }
  await work;
  return json({ done: true });
}

function runAdminAction(req: Request, payload: Payload): Promise<Response> | Response {
  switch (payload.action) {
    case 'season':
      return setSeason(req, payload);
    case 'discover':
      return discover(req);
    case 'refreshLeague':
      return withLeague(req, payload, (season, league) => refreshLeague(season, league, true));
    case 'refreshGames':
      return withLeague(req, payload, (_season, league) => refreshGames(league));
    default:
      return json({ error: `Unbekannte action: ${payload.action ?? ''}` }, 400);
  }
}

async function setSeason(req: Request, payload: Payload): Promise<Response> {
  const slug = tournamentSlug(String(payload.link ?? ''));
  if (!slug) {
    return json(
      {
        error: localized(req, 'Das ist kein Playerzone-Turnierlink.', 'That is not a playerzone tournament link.'),
      },
      400
    );
  }
  return json(await activateSeason(slug));
}

async function discover(req: Request): Promise<Response> {
  const active = await activeLeagues();
  if (!active) return json({ error: localized(req, 'Keine aktive Saison.', 'No active season.') }, 404);
  return json(active);
}

type ActiveLeagues = NonNullable<Awaited<ReturnType<typeof activeLeagues>>>;

/** Runs an action on the league the payload names, or answers 404. */
async function withLeague(
  req: Request,
  payload: Payload,
  action: (season: ActiveLeagues['season'], league: ActiveLeagues['leagues'][number]) => Promise<unknown>
): Promise<Response> {
  const active = await activeLeagues();
  const league = active?.leagues.find((candidate) => candidate.id === Number(payload.leagueId));
  if (!active || !league) return json({ error: localized(req, 'Liga nicht gefunden.', 'League not found.') }, 404);
  return json(await action(active.season, league));
}

async function isAdmin(authHeader: string): Promise<boolean> {
  if (!authHeader) return false;
  const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });
  const [bundesligaAdmin, supabaseAdmin] = await Promise.all([
    caller.rpc('authorize', { requested_permission: 'bundesliga.admin' }),
    caller.rpc('authorize', { requested_permission: 'supabase.admin' }),
  ]);
  return bundesligaAdmin.data === true || supabaseAdmin.data === true;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
