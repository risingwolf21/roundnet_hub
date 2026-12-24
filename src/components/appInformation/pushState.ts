import { PUSH_OPTED_OUT_KEY } from '@/features/push/pushSubscription';

export type PushState = 'granted' | 'denied' | 'default' | 'off' | 'unsupported';

/** Whether this device gets pushes: the permission of the browser, or off after switching them off in the app. */
export const pushState = (): PushState => {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
  if (localStorage.getItem(PUSH_OPTED_OUT_KEY)) return 'off';
  return Notification.permission;
};
