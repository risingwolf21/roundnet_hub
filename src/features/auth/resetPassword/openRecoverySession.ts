import { supabase } from '@/lib/supabase';
import { captureException } from '@sentry/react';
import i18n from 'i18next';

/**
 * Signs the person in with the link of the recovery e-mail. Returns why that failed, or null when it worked.
 *
 * The client runs with `detectSessionInUrl: false`, so the recovery token is NOT picked up
 * automatically — we parse it here. Supabase (implicit flow) redirects to
 * `…/auth/reset-password#access_token=…&refresh_token=…&type=recovery`.
 */
export async function openRecoverySession(): Promise<string | null> {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));

  // 1) Error handed back in the hash (e.g. expired link).
  if (hash.get('error')) {
    return hash.get('error_description')?.replace(/\+/g, ' ') ?? i18n.t('auth.reset.invalidLink');
  }

  // 2) Implicit flow: tokens in the hash.
  const access_token = hash.get('access_token');
  const refresh_token = hash.get('refresh_token');
  if (access_token && refresh_token) {
    return finishSignIn(await supabase.auth.setSession({ access_token, refresh_token }));
  }

  // 3) PKCE flow fallback: ?code=… in the query string.
  const code = new URLSearchParams(window.location.search).get('code');
  if (code) return finishSignIn(await supabase.auth.exchangeCodeForSession(code));

  // 4) No token, but maybe a recovery session already exists (e.g. page reload).
  const { data } = await supabase.auth.getSession();
  return data.session ? null : i18n.t('auth.reset.noValidLink');
}

function finishSignIn({ error }: { error: Error | null }) {
  if (error) {
    captureException(error);
    return i18n.t('auth.reset.invalidLink');
  }
  // Drop the token from the URL so it isn't left in history.
  window.history.replaceState(null, '', window.location.pathname);
  return null;
}
