// Sends the pushes waiting in the outbox. The database calls it when there are due jobs.
// The database part is in queue.ts, sending to one device in sendToTarget.ts.
import * as Sentry from 'sentry';
import { initSentry, withSentry } from '../_shared/sentry.ts';
import { isWorkerCall, notAWorkerCall } from '../_shared/worker.ts';
import webpush from 'web-push';
import {
  claimJob,
  fetchDueJobs,
  fetchPendingTargets,
  type Job,
  markJobSent,
  retryJobLater,
  supabase,
} from './queue.ts';
import { sendToTarget, type TargetResult } from './sendToTarget.ts';

initSentry(Sentry, [Sentry.supabaseIntegration({ supabaseClient: supabase })]);

const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')!;
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!;
// Contact the push services (Apple, Google, Mozilla) can reach about this sender; set per Supabase project.
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com';

const BATCH = parseInt(Deno.env.get('PUSH_WORKER_BATCH') ?? '100', 10);
/** How many jobs (one per person) are handled at the same time. */
const JOB_CONCURRENCY = 10;
/** To how many devices of one person a push is sent at the same time. */
const CONCURRENCY = 10;

// Wrap VAPID setup with error handling to catch configuration issues early
try {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    throw new Error('VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY environment variables are not set');
  }
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
} catch (e: any) {
  Sentry.captureException(e, {
    extra: {
      message: 'Failed to set VAPID details',
      vapidPublicKey: VAPID_PUBLIC_KEY ? 'present' : 'missing',
      vapidPrivateKey: VAPID_PRIVATE_KEY ? 'present' : 'missing',
    },
    tags: {
      errorType: 'vapid_setup_failure',
    },
  });
  throw e; // Re-throw to prevent the worker from starting with invalid config
}

async function handleRun(): Promise<Response> {
  const start = Date.now();
  const due = await fetchDueJobs(BATCH);

  const summary: any = { scanned: due.length, claimed: 0, ok: 0, fail: 0, jobs: [] as any[] };

  for (let start = 0; start < due.length; start += JOB_CONCURRENCY) {
    await Promise.all(due.slice(start, start + JOB_CONCURRENCY).map((job) => claimAndProcess(job, summary)));
  }

  reportAuthFailures(summary.jobs.flatMap((job: any) => job.results ?? []));

  summary.ms = Date.now() - start;
  return new Response(JSON.stringify(summary, null, 2), {
    headers: { 'content-type': 'application/json' },
    status: 200,
  });
}

async function claimAndProcess(job: Job, summary: any) {
  const claimed = await claimJob(job.id);
  if (!claimed) return;
  summary.claimed++;
  try {
    const result = await processJob(job);
    summary.ok += result.sent ? 1 : 0;
    summary.fail += result.sent ? 0 : 1;
    summary.jobs.push(result);
  } catch (e: any) {
    summary.fail++;
    summary.jobs.push({ jobId: job.id, error: e?.message ?? String(e) });
    await retryJobLater(job.id, job.attempt_count + 1);
  }
}

async function processJob(job: Job) {
  const targets = await fetchPendingTargets(job.id);
  if (targets.length === 0) {
    await markJobSent(job.id);
    return { jobId: job.id, sent: true, targets: 0 };
  }

  const results: TargetResult[] = [];
  for (let start = 0; start < targets.length; start += CONCURRENCY) {
    const chunk = targets.slice(start, start + CONCURRENCY);
    results.push(...(await Promise.all(chunk.map((target) => sendToTarget(job, target)))));
  }

  const allSent = results.every((result) => result.ok);
  if (allSent) await markJobSent(job.id);
  else await retryJobLater(job.id, job.attempt_count + 1);
  return { jobId: job.id, sent: allSent, targets: targets.length, results };
}

/** Wrong keys fail for every device, so they are reported once per run. */
function reportAuthFailures(results: TargetResult[]) {
  const failures = results.filter((result) => result.reason === 'auth_failure');
  if (failures.length === 0) return;
  Sentry.captureMessage('Push services reject our requests (400-403): check the VAPID keys and VAPID_SUBJECT', {
    level: 'error',
    extra: { count: failures.length, statuses: [...new Set(failures.map((result) => result.status))] },
    tags: { pushErrorType: 'auth_failure' },
  });
}

Deno.serve(
  withSentry(Sentry, async (req) => {
    try {
      // Health check
      const url = new URL(req.url);
      if (url.pathname.endsWith('/health')) {
        return new Response(JSON.stringify({ ok: true, time: new Date().toISOString() }), {
          headers: { 'content-type': 'application/json' },
        });
      }

      if (!(await isWorkerCall(req))) return notAWorkerCall();

      // Only POST and GET are allowed.
      if (req.method !== 'POST' && req.method !== 'GET') {
        return new Response('method not allowed', { status: 405 });
      }

      return await handleRun();
    } catch (e: any) {
      Sentry.captureException(e);
      return new Response(JSON.stringify({ ok: false, error: e?.message ?? String(e) }), { status: 500 });
    }
  })
);
