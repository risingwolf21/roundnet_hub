// Nightly (cron announcement_image_cleanup): removes files in the announcement bucket that no
// announcement_images row names any more and that are older than a day. The database lists them;
// the files are deleted through the Storage API, which removes the stored file as well as its row.
import * as Sentry from 'sentry';
import { withSentry } from '../_shared/sentry.ts';
import { isWorkerCall, notAWorkerCall } from '../_shared/worker.ts';
import { createClient } from 'supabase';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Sentry.init({
  dsn: Deno.env.get('SENTRY_DSN') ?? '',
  defaultIntegrations: false,
  tracesSampleRate: 1.0,
  sendDefaultPii: true,
});

Sentry.setTag('region', Deno.env.get('SB_REGION'));
Sentry.setTag('execution_id', Deno.env.get('SB_EXECUTION_ID'));

Deno.serve(withSentry(Sentry, async (req) => {
  if (!(await isWorkerCall(req))) return notAWorkerCall();
  try {
    const { data: paths, error } = await supabase.rpc('announcement_orphan_images');
    if (error) throw error;
    if (paths.length > 0) {
      const { error: removeError } = await supabase.storage.from('announcement').remove(paths);
      if (removeError) throw removeError;
    }
    return new Response(JSON.stringify({ removed: paths.length }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (error) {
    Sentry.captureException(error);
    await Sentry.flush(2000);
    return new Response(String(error), { status: 500 });
  }
}));
