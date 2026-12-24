import * as Sentry from 'sentry';
import { initSentry, withSentry } from '../_shared/sentry.ts';
import { createAdminClient } from '../_shared/supabaseAdmin.ts';
import { buildCalendar } from './calendar.ts';

const supabase = createAdminClient();

initSentry(Sentry, [Sentry.supabaseIntegration({ supabaseClient: supabase })]);

Deno.serve(
  withSentry(Sentry, async (req) => {
    const url = new URL(req.url);

    const pathParts = url.pathname.split('/');

    // The feed is addressed by the user's secret feed token, never by the user id.
    const token = pathParts[pathParts.length - 2];
    const fileName = pathParts[pathParts.length - 1];

    // calendar.ics: only events the user attends; all.ics: every event in their groups they haven't declined.
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!token || !UUID.test(token) || (fileName !== 'calendar.ics' && fileName !== 'all.ics')) {
      return new Response('Not Found', { status: 404 });
    }
    const all = fileName === 'all.ics';

    const { data: feed, error: feedError } = await supabase
      .from('calendar_feed_tokens')
      .select('user')
      .eq('token', token)
      .maybeSingle();

    if (feedError) return new Response('DB error', { status: 500 });
    if (!feed) return new Response('Not Found', { status: 404 });

    const { data: rows, error } = await supabase.rpc('calendar_feed_events', { p_token: token, p_all: all });

    if (error) {
      Sentry.captureException(error);
      return new Response('DB error', { status: 500 });
    }

    return new Response(buildCalendar(rows ?? [], all), {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        // Clients (v. a. Google) cachen stark; 5–15 Min sind ok
        'Cache-Control': 'public, max-age=600',
      },
    });
  })
);

/* To invoke locally:

  1. Run `supabase start` (see: https://supabase.com/docs/reference/cli/supabase-start)
  2. Make an HTTP request:

  curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/ical' \
    --header 'Authorization: Bearer REMOVED_KEY' \
    --header 'Content-Type: application/json' \
    --data '{"name":"Functions"}'

*/
