// Nightly (cron announcement_image_cleanup): removes files of announcements and of the event chat that
// nothing names any more and that are older than a day. The database lists them; the files are deleted
// through the Storage API, which removes the stored file as well as its row.
import * as Sentry from 'sentry';
import { initSentry, withSentry } from '../_shared/sentry.ts';
import { isWorkerCall, notAWorkerCall } from '../_shared/worker.ts';
import { createClient } from 'supabase';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

initSentry(Sentry);

const BUCKETS = [
  { bucket: 'announcement', orphans: 'announcement_orphan_images' },
  { bucket: 'event-comment', orphans: 'event_comment_orphan_images' },
];

/** Removes the bucket's unused files; returns how many. */
const cleanUp = async ({ bucket, orphans }: (typeof BUCKETS)[number]): Promise<number> => {
  const { data: paths, error } = await supabase.rpc(orphans);
  if (error) throw error;
  if (paths.length === 0) return 0;
  const { error: removeError } = await supabase.storage.from(bucket).remove(paths);
  if (removeError) throw removeError;
  return paths.length;
};

Deno.serve(
  withSentry(Sentry, async (req) => {
    if (!(await isWorkerCall(req))) return notAWorkerCall();
    try {
      let removed = 0;
      for (const bucket of BUCKETS) removed += await cleanUp(bucket);
      return new Response(JSON.stringify({ removed }), {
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
