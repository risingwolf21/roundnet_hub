// @/push/WebPushKeeper.tsx
import { getDeviceId } from '@/hooks/useDeviceId';
import { NotificationsRepository } from '@/repository/NotificationsRepository';
import { captureException } from '@sentry/react';
import { type Session } from '@supabase/supabase-js';
import { PropsWithChildren, useEffect } from 'react';

type Props = PropsWithChildren & {
  session: Session | null; // reingegeben aus deinem Auth-Context
  vapidPublicKey: string;
};

// Set when the person turns push off in Profile > Notifications; until they turn it on again this device isn't
// subscribed automatically.
export const PUSH_OPTED_OUT_KEY = 'push:optedOut';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}
function arrayBufferToBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let str = '';
  for (let i = 0; i < bytes.byteLength; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str);
}

export default function WebPushKeeper({ children, session, vapidPublicKey }: Props) {
  const deviceId = getDeviceId();

  async function upsertToDb(sub: PushSubscription) {
    const p_p256dh = arrayBufferToBase64(sub.getKey('p256dh')!);
    const p_auth = arrayBufferToBase64(sub.getKey('auth')!);
    if (!p_p256dh || !p_auth) {
      throw new Error('missing_keys');
    }
    const { data } = await NotificationsRepository.upsertWebPushSubscription({
      p_endpoint: sub.endpoint,
      p_p256dh,
      p_auth,
      p_device_id: deviceId,
      p_user_agent: navigator.userAgent,
      p_platform: /Android/i.test(navigator.userAgent)
        ? 'android'
        : /iPhone|iPad|iPod/i.test(navigator.userAgent)
          ? 'ios'
          : 'desktop',
    }).throwOnError();
    return data;
  }

  useEffect(() => {
    (async () => {
      try {
        if (!session?.user) {
          return;
        }
        if (!('serviceWorker' in navigator) || !('PushManager' in window) || !vapidPublicKey) {
          return;
        }
        if (localStorage.getItem(PUSH_OPTED_OUT_KEY)) {
          return;
        }
        if (Notification.permission === 'default') {
          const perm = await Notification.requestPermission();
          if (perm !== 'granted') {
            return;
          }
        } else if (Notification.permission === 'denied') {
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        // A subscription made with an older VAPID key is rejected by the push services (400/403) forever, so swap it.
        const subKey = sub?.options?.applicationServerKey;
        if (
          sub &&
          subKey &&
          arrayBufferToBase64(subKey) !== arrayBufferToBase64(urlBase64ToUint8Array(vapidPublicKey).buffer)
        ) {
          await sub.unsubscribe();
          sub = null;
        }
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
          });
        }

        // Saved on every app start (not just once): this restores a device the server revoked and moves it to
        // whoever is logged in now, e.g. after an account switch on a shared phone.
        const saved = await upsertToDb(sub);

        // The push worker stores it when the push service rejected this subscription (400-403). The browser can't
        // tell, so swap it for a new one; permission is already granted, so the person sees nothing.
        if (saved?.last_status && saved.last_status >= 400 && saved.last_status <= 403) {
          await sub.unsubscribe();
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
          });
          await upsertToDb(sub);
        }
      } catch (e) {
        captureException(e, {
          extra: {
            deviceId,
            userAgent: navigator.userAgent,
          },
          tags: { type: 'UpsertWebPushSubscription', scope: 'notifications' },
        });
      }
    })();
  }, [session?.user?.id, vapidPublicKey]);

  return children;
}
