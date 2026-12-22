import * as Sentry from 'sentry';
import { initSentry, withSentry } from '../_shared/sentry.ts';
import { isWorkerCall, notAWorkerCall } from '../_shared/worker.ts';
import { createClient } from 'supabase';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

initSentry(Sentry);

Deno.serve(
  withSentry(Sentry, async (req) => {
    if (!(await isWorkerCall(req))) return notAWorkerCall();
    try {
      const { data, error } = await supabase.rpc('send_answer_deadline_reminders');
      if (error) throw error;
      return new Response(JSON.stringify({ sent: data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    } catch (error) {
      Sentry.captureException(error);
      await Sentry.flush(2000);
      return new Response(String(error), { status: 500 });
    }
  })
);
