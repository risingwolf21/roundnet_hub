// Signing in as a guest restarts the app with the new session, which remounts the invite page. The
// name is kept here so the page can finish joining the group once the guest is signed in.
const PENDING_KEY = 'trial-invite-pending';

/** The name of the guest who is about to join with this invite, or null. */
export const readPendingName = (token: string): string | null => {
  try {
    const saved = sessionStorage.getItem(PENDING_KEY);
    const pending = saved ? (JSON.parse(saved) as { token: string; name: string }) : null;
    return pending?.token === token ? pending.name : null;
  } catch {
    return null;
  }
};

export const savePendingName = (token: string, name: string) => {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ token, name }));
  } catch {
    // Storage unavailable: the guest then joins by tapping the button once more.
  }
};

export const clearPendingName = () => {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Storage unavailable: nothing was saved.
  }
};
