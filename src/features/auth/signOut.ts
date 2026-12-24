import { supabase } from '@/lib/supabase';
import { captureException } from '@sentry/react';

/**
 * Logs out this device only (`scope: 'local'`), the expected behaviour for a Logout button.
 *
 * supabase-js removes the session first, whatever the server answers, and onAuthStateChange('SIGNED_OUT') then clears
 * the caches and shows the login. An error only means the server didn't revoke the token. Don't clean up again here:
 * the answer can come late, when somebody has already logged in again.
 */
export async function signOut(): Promise<void> {
  await unbindPushSubscription();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) captureException(error);
}

/**
 * Stops pushes for the logged-out account reaching this device. Must run while still authenticated (RLS). The browser
 * subscription is kept, so the next login on this device re-registers it for that account.
 */
async function unbindPushSubscription(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription) return;
    await supabase
      .schema('notifications')
      .from('web_push_subscriptions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('endpoint', subscription.endpoint)
      .throwOnError();
  } catch (error: unknown) {
    captureException(error);
  }
}
