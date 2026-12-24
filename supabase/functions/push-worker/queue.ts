// Everything the push worker reads and writes in the database (schema `notifications`):
// a job (notification_outbox) is one push, its targets (notification_outbox_targets) are the devices that get it.
import { createAdminClient } from '../_shared/supabaseAdmin.ts';
import type { Database } from '../_shared/supabase-generated.types.ts';

export const supabase = createAdminClient();

export type Job = Database['notifications']['Tables']['notification_outbox']['Row'];

export type Subscription = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  revoked_at: string | null;
  last_status: number | null;
};

export type TargetRow = {
  outbox_id: number;
  subscription_id: string;
  status: 'pending' | 'sent' | 'failed' | 'skipped';
  attempt_count: number;
  last_status: number | null;
  last_error: string | null;
  next_attempt_at: string;
  web_push_subscriptions?: Subscription | null;
};

const MAX_JOB_ATTEMPTS = parseInt(Deno.env.get('PUSH_WORKER_MAX_JOB_ATTEMPTS') ?? '8', 10);
const BACKOFF_CAP_SECONDS = parseInt(Deno.env.get('PUSH_WORKER_BACKOFF_CAP_SECONDS') ?? '1800', 10); // 30 min

function nowIso() {
  return new Date().toISOString();
}

/** When to try again after this many failed attempts. */
function nextAttemptAt(attempts: number) {
  // capped exponential (1, 2, 4, 8, 16, 30, 30, ... minutes): the default 8 job attempts span about 1.5 hours,
  // so a push service outage of that length doesn't drop notifications
  const base = 30 * 2 ** attempts;
  const seconds = Math.min(BACKOFF_CAP_SECONDS, base);
  return new Date(Date.now() + seconds * 1000).toISOString();
}

export async function fetchDueJobs(limit: number): Promise<Job[]> {
  const { data, error } = await supabase
    .schema('notifications')
    .from('notification_outbox')
    .select('*')
    .eq('status', 'pending')
    .lte('next_attempt_at', nowIso())
    .order('next_attempt_at', { ascending: true })
    .limit(limit);

  if (error) throw error;
  return data ?? [];
}

// A claimed job whose run dies before finishing stays 'processing'; once this lease has passed,
// run_push_worker_if_needed() sets it back to 'pending'.
const CLAIM_LEASE_SECONDS = 600;

export async function claimJob(jobId: number): Promise<boolean> {
  // Optimistic locking: only claim if still 'pending'
  const { data, error } = await supabase
    .schema('notifications')
    .from('notification_outbox')
    .update({ status: 'processing', next_attempt_at: new Date(Date.now() + CLAIM_LEASE_SECONDS * 1000).toISOString() })
    .eq('id', jobId)
    .eq('status', 'pending')
    .select('id')
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return !!data;
}

export async function fetchPendingTargets(jobId: number): Promise<TargetRow[]> {
  // Revoked devices are filtered in code: a filter on the joined table is awkward in PostgREST.
  const { data, error } = await supabase
    .schema('notifications')
    .from('notification_outbox_targets')
    .select(
      `
      outbox_id,
      subscription_id,
      status,
      attempt_count,
      last_status,
      last_error,
      next_attempt_at,
      web_push_subscriptions (
        id, endpoint, p256dh, auth, revoked_at, last_status
      )
    `
    )
    .eq('outbox_id', jobId)
    .eq('status', 'pending')
    .lte('next_attempt_at', nowIso());

  if (error) throw error;
  const rows = (data ?? []) as TargetRow[];
  return rows.filter((target) => !target.web_push_subscriptions?.revoked_at);
}

export async function markTargetSent(jobId: number, subId: string, statusCode: number) {
  const { error } = await supabase
    .schema('notifications')
    .from('notification_outbox_targets')
    .update({
      status: 'sent',
    })
    .eq('outbox_id', jobId)
    .eq('subscription_id', subId);

  if (error) throw error;
  await supabase
    .schema('notifications')
    .rpc('inc_target_attempt', { p_outbox_id: jobId, p_subscription_id: subId, p_status: statusCode });
}

export async function markTargetSkipped(jobId: number, subId: string, statusCode: number, message: string) {
  const { error } = await supabase
    .schema('notifications')
    .from('notification_outbox_targets')
    .update({
      status: 'skipped',
    })
    .eq('outbox_id', jobId)
    .eq('subscription_id', subId);
  if (error) throw error;
  await supabase.schema('notifications').rpc('inc_target_attempt', {
    p_outbox_id: jobId,
    p_subscription_id: subId,
    p_status: statusCode,
    p_error: message,
  });
}

export async function backoffTarget(
  jobId: number,
  subId: string,
  attemptsNext: number,
  statusCode: number | null,
  message: string
) {
  const { error } = await supabase
    .schema('notifications')
    .from('notification_outbox_targets')
    .update({
      attempt_count: attemptsNext,
      next_attempt_at: nextAttemptAt(attemptsNext),
      last_status: statusCode,
      last_error: message,
    })
    .eq('outbox_id', jobId)
    .eq('subscription_id', subId);

  if (error) throw error;
}

// The app reads last_status on its next start and silently gets a new subscription when it is 400-403.
export async function setSubscriptionStatus(subId: string, status: number | null, message: string | null) {
  const { error } = await supabase
    .schema('notifications')
    .from('web_push_subscriptions')
    .update({ last_status: status, last_error: message })
    .eq('id', subId);
  if (error) throw error;
}

export async function revokeSubscription(subId: string) {
  const { error } = await supabase
    .schema('notifications')
    .from('web_push_subscriptions')
    .update({ revoked_at: nowIso() })
    .eq('id', subId);
  if (error) throw error;
}

async function updateJob(jobId: number, changes: Partial<Job>) {
  const { error } = await supabase.schema('notifications').from('notification_outbox').update(changes).eq('id', jobId);
  if (error) throw error;
}

export const markJobSent = (jobId: number) => updateJob(jobId, { status: 'sent', sent_at: nowIso() });

/** Plans the next try of a job, or gives it up after too many. */
export async function retryJobLater(jobId: number, attemptsNext: number) {
  if (attemptsNext >= MAX_JOB_ATTEMPTS) {
    await updateJob(jobId, { status: 'dead', attempt_count: attemptsNext, last_error: 'max attempts reached' });
    return;
  }
  await updateJob(jobId, {
    status: 'pending',
    attempt_count: attemptsNext,
    next_attempt_at: nextAttemptAt(attemptsNext),
  });
}
