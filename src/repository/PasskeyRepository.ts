import { supabase } from '@/lib/supabase';

export type Passkey = { id: string; friendly_name?: string; created_at: string; last_used_at?: string };

/** Older browsers have no passkeys at all. */
export const supportsPasskeys = () => 'PublicKeyCredential' in window;

// The device prompt was closed, timed out or was replaced by a newer one. The browser doesn't say which.
const isCancelled = (error: Error) => ['NotAllowedError', 'AbortError'].includes(error.name);

/** Passkeys are an experimental Supabase feature: https://supabase.com/docs/guides/auth/passkeys */
export const PasskeyRepository = {
  /** Opens the device prompt and starts the session. Does nothing if the user cancels. */
  async signIn(): Promise<void> {
    const { error } = await supabase.auth.signInWithPasskey();
    if (error && !isCancelled(error)) throw error;
  },

  /** Opens the device prompt and saves the new passkey. Returns false if the user cancels. */
  async add(): Promise<boolean> {
    const { error } = await supabase.auth.registerPasskey();
    if (error && isCancelled(error)) return false;
    if (error) throw error;
    return true;
  },

  async fetchOwn(): Promise<Passkey[]> {
    const { data, error } = await supabase.auth.passkey.list();
    if (error) throw error;
    return data;
  },

  async remove(passkeyId: string): Promise<void> {
    const { error } = await supabase.auth.passkey.delete({ passkeyId });
    if (error) throw error;
  },
};
