import { queryClient } from '@/lib/queryClient';
import { useState } from 'react';

/** The update check can hang on a bad connection; the refresh goes on without it then. */
const UPDATE_CHECK_TIMEOUT_MS = 2000;
/** Keeps the spinner visible for a moment, so the person sees that something happened. */
const SPINNER_MS = 800;

/** "Refresh" in the menu: looks for a new app version, empties the cached data and reloads the page. */
export function useAppUpdate() {
  const [isUpdating, setIsUpdating] = useState(false);

  const start = async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      await checkForNewVersion();
      await queryClient.cancelQueries();
      await queryClient.resetQueries();
      await wait(SPINNER_MS);
      window.location.reload();
    } catch (error) {
      console.error('Update failed:', error);
    } finally {
      setIsUpdating(false);
    }
  };

  return { isUpdating, start };
}

async function checkForNewVersion() {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return;
  try {
    await Promise.race([registration.update(), wait(UPDATE_CHECK_TIMEOUT_MS)]);
  } catch (error) {
    console.warn('SW update check failed or timed out', error);
  }
}

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
