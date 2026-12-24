// Sends one push to one device and records the outcome.
import * as Sentry from 'sentry';
import webpush from 'web-push';
import { failureReason } from './failureReason.ts';
import {
  backoffTarget,
  type Job,
  markTargetSent,
  markTargetSkipped,
  revokeSubscription,
  setSubscriptionStatus,
  type Subscription,
  type TargetRow,
} from './queue.ts';

const MAX_TARGET_ATTEMPTS = parseInt(Deno.env.get('PUSH_WORKER_MAX_TARGET_ATTEMPTS') ?? '5', 10);

// Without this, one push service that never answers would hold up the whole run.
const ANSWER_TIMEOUT_MS = 10_000;

export type TargetResult = {
  subId: string;
  ok: boolean;
  status: number;
  action?: 'revoke+skip' | 'backoff';
  attemptsNext?: number;
  reason?: string;
};

export async function sendToTarget(job: Job, target: TargetRow): Promise<TargetResult> {
  const sub = target.web_push_subscriptions!;
  const validation = validateSubscription(sub);
  if (!validation.valid) return dropInvalidSubscription(job, sub, validation.reason);

  try {
    const response = await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } } as any,
      JSON.stringify({ title: job.title, body: job.body, data: job.data ?? {} }),
      // Always 'high': phones hold back 'normal' pushes while they sleep, and each of ours shows a notification.
      { TTL: job.ttl_seconds ?? undefined, urgency: 'high', timeout: ANSWER_TIMEOUT_MS } as any
    );
    // web-push resolves on 201/204 typically
    const status = (response as any)?.statusCode ?? 201;
    await markTargetSent(job.id, sub.id, status);
    if (sub.last_status !== null) await setSubscriptionStatus(sub.id, null, null);
    return { subId: sub.id, ok: true, status };
  } catch (error: any) {
    return handleSendError(job, target, sub, error);
  }
}

function validateSubscription(sub: Subscription): { valid: boolean; reason?: string } {
  if (!sub) {
    return { valid: false, reason: 'subscription is null' };
  }
  if (!sub.endpoint || typeof sub.endpoint !== 'string' || sub.endpoint.trim().length === 0) {
    return { valid: false, reason: 'invalid or missing endpoint' };
  }
  if (!sub.p256dh || typeof sub.p256dh !== 'string' || sub.p256dh.trim().length === 0) {
    return { valid: false, reason: 'invalid or missing p256dh key' };
  }
  if (!sub.auth || typeof sub.auth !== 'string' || sub.auth.trim().length === 0) {
    return { valid: false, reason: 'invalid or missing auth key' };
  }
  // Basic URL validation for endpoint
  try {
    new URL(sub.endpoint);
  } catch {
    return { valid: false, reason: 'endpoint is not a valid URL' };
  }
  return { valid: true };
}

async function dropInvalidSubscription(job: Job, sub: Subscription, reason?: string): Promise<TargetResult> {
  const message = `Invalid subscription: ${reason}`;
  Sentry.captureMessage(message, {
    level: 'warning',
    extra: { jobId: job.id, subId: sub?.id, reason },
    tags: { pushErrorType: 'invalid_subscription' },
  });
  await revokeSubscription(sub.id);
  await markTargetSkipped(job.id, sub.id, 0, message);
  return { subId: sub.id, ok: false, status: 0, action: 'revoke+skip', reason };
}

/** A device that is gone is dropped; everything else is tried again later. */
async function handleSendError(job: Job, target: TargetRow, sub: Subscription, error: any): Promise<TargetResult> {
  // The Deno HTTP layer may return the status as a string (e.g. "410"), which breaks strict === comparisons.
  const status = Number(error?.statusCode ?? error?.response?.statusCode ?? error?.body?.statusCode) || 0;
  const message = error?.message ?? 'send error';
  const reason = failureReason(status);

  if (reason === 'endpoint_gone') {
    // Expected, so not reported to Sentry.
    await revokeSubscription(sub.id);
    await markTargetSkipped(job.id, sub.id, status, message);
    return { subId: sub.id, ok: false, status, action: 'revoke+skip', reason };
  }

  if (reason === 'unknown_error') reportUnknownError(job, sub, error, status, message);
  const attemptsNext = Math.min(target.attempt_count + 1, MAX_TARGET_ATTEMPTS);
  await backoffTarget(job.id, sub.id, attemptsNext, status, message);
  // Not revoked: that once wiped every device when the VAPID keys were broken; the device is fine, we are not.
  // The run reports these once, at its end.
  if (reason === 'auth_failure') await setSubscriptionStatus(sub.id, status, message);
  return { subId: sub.id, ok: false, status, action: 'backoff', attemptsNext, reason };
}

function reportUnknownError(job: Job, sub: Subscription, error: any, status: number, message: string) {
  Sentry.captureException(error, {
    extra: {
      message,
      statusCode: status,
      errorName: error?.name,
      errorStack: error?.stack,
      endpoint: sub.endpoint,
      jobId: job.id,
      subId: sub.id,
      rawErrorBody: error?.body,
      rawErrorHeaders: error?.headers,
      fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
    },
    tags: {
      pushErrorType: error?.name || 'unknown',
      statusCode: String(status),
      errorCategory: 'unknown',
    },
  });
}
