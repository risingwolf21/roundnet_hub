export type FailureReason = 'auth_failure' | 'endpoint_gone' | 'rate_limit' | 'server_error' | 'unknown_error';

/** What a refused push means, by the HTTP status of the push service (0 = no answer). */
export function failureReason(status: number): FailureReason {
  // The VAPID keys or something else on our side is wrong.
  if (status === 400 || status === 401 || status === 403) return 'auth_failure';
  // The device unsubscribed or the subscription expired.
  if (status === 404 || status === 410) return 'endpoint_gone';
  if (status === 429) return 'rate_limit';
  if (status >= 500 && status < 600) return 'server_error';
  return 'unknown_error';
}
