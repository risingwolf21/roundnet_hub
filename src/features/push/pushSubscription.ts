import { getDeviceId } from '@/hooks/useDeviceId';
import { NotificationsRepository } from '@/repository/NotificationsRepository';

/**
 * The browser gives a device a "push subscription", and the server sends pushes to every subscription it has
 * saved. These functions create one and save it for this device.
 */

// Set when the person turns push off in Profile > Notifications; until they turn it on again this device isn't
// subscribed automatically.
export const PUSH_OPTED_OUT_KEY = 'push:optedOut';

/** Whether this browser can get pushes at all. An iPhone can only do so in the installed app. */
export const isPushSupported = () =>
  'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;

/** Asks the browser for a new subscription. The VAPID key tells the push service which server may use it. */
export const subscribeToPush = (registration: ServiceWorkerRegistration, vapidPublicKey: string) =>
  registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToBytes(vapidPublicKey),
  });

export async function savePushSubscription(subscription: PushSubscription) {
  const p_p256dh = bytesToBase64(subscription.getKey('p256dh')!);
  const p_auth = bytesToBase64(subscription.getKey('auth')!);
  if (!p_p256dh || !p_auth) throw new Error('missing_keys');
  const { data } = await NotificationsRepository.upsertWebPushSubscription({
    p_endpoint: subscription.endpoint,
    p_p256dh,
    p_auth,
    p_device_id: getDeviceId(),
    p_user_agent: navigator.userAgent,
    p_platform: platform(),
  }).throwOnError();
  return data;
}

/** Whether the subscription was made with another VAPID key. The push services reject such a one forever. */
export const hasOtherVapidKey = (subscription: PushSubscription, vapidPublicKey: string) => {
  const usedKey = subscription.options?.applicationServerKey;
  return !!usedKey && bytesToBase64(usedKey) !== bytesToBase64(base64UrlToBytes(vapidPublicKey).buffer);
};

/** Whether this device has a push subscription the server still delivers to. */
export async function isPushActiveOnThisDevice() {
  if (!('serviceWorker' in navigator)) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    return !!subscription && (await NotificationsRepository.isWebPushSubscriptionActive(subscription.endpoint));
  } catch {
    return false;
  }
}

const platform = () => {
  if (/Android/i.test(navigator.userAgent)) return 'android';
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return 'ios';
  return 'desktop';
};

function base64UrlToBytes(base64Url: string) {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

const bytesToBase64 = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
