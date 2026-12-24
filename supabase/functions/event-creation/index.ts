// Follow this setup guide to integrate the Deno language server with your editor:
// https://deno.land/manual/getting_started/setup_your_environment
// This enables autocomplete, go to definition, etc.
import { format } from 'date-fns';
import * as Sentry from 'sentry';
import { initSentry, withSentry } from '../_shared/sentry.ts';
import { createAdminClient } from '../_shared/supabaseAdmin.ts';
import { isWorkerCall, notAWorkerCall } from '../_shared/worker.ts';

const supabase = createAdminClient();

initSentry(Sentry, [Sentry.supabaseIntegration({ supabaseClient: supabase })]);

Deno.serve(
  withSentry(Sentry, async (req: Request) => {
    if (!(await isWorkerCall(req))) return notAWorkerCall();
    try {
      const { error } = await supabase
        .rpc('create_next_occurrences', {
          p_run_at: format(new Date(), "yyyy-MM-dd'T'HH:mm:ss.SSSXXX"),
          p_horizon: '30 days',
        })
        .throwOnError();

      if (error) {
        throw error;
      }

      // Return the response with the correct content type header
      return new Response('Success', {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
        },
      });
    } catch (error) {
      Sentry.captureException(error);
      return new Response(JSON.stringify(error), { status: 500 });
    }
  })
);

// To invoke:
// curl -i --location --request POST 'http://localhost:54321/functions/v1/' \
//   --header 'Authorization: Bearer REMOVED_KEY' \
//   --header 'Content-Type: application/json' \
//   --data '{"name":"Functions"}'
