import { getDeviceId } from '@/hooks/useDeviceId';
import { captureException } from '@sentry/react';
import type { Session } from '@supabase/supabase-js';
import { type PropsWithChildren, useEffect } from 'react';
import { hasOtherVapidKey, PUSH_OPTED_OUT_KEY, savePushSubscription, subscribeToPush } from './pushSubscription';

type Props = PropsWithChildren & {
  session: Session | null;
  vapidPublicKey: string;
};

/** Keeps the push subscription of this device alive: checks and saves it on every app start. */
export default function WebPushKeeper({ children, session, vapidPublicKey }: Props) {
  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId || !vapidPublicKey) return;
    keepSubscribed(vapidPublicKey).catch((error) =>
      captureException(error, {
        extra: { deviceId: getDeviceId(), userAgent: navigator.userAgent },
        tags: { type: 'UpsertWebPushSubscription', scope: 'notifications' },
      })
    );
  }, [userId, vapidPublicKey]);

  return children;
}

async function keepSubscribed(vapidPublicKey: string) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  if (localStorage.getItem(PUSH_OPTED_OUT_KEY)) return;
  if (!(await isAllowedToNotify())) return;

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && hasOtherVapidKey(subscription, vapidPublicKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await subscribeToPush(registration, vapidPublicKey);

  // Saved on every app start (not just once): this restores a device the server revoked and moves it to
  // whoever is logged in now, e.g. after an account switch on a shared phone.
  const saved = await savePushSubscription(subscription);

  // The browser can't tell when the push service rejected this subscription, so swap it for a new one;
  // permission is already granted, so the person sees nothing.
  if (wasRejected(saved?.last_status)) {
    await subscription.unsubscribe();
    await savePushSubscription(await subscribeToPush(registration, vapidPublicKey));
  }
}

/** Asks for the permission if the person has not decided yet. */
const isAllowedToNotify = async () => {
  if (Notification.permission !== 'default') return Notification.permission === 'granted';
  return (await Notification.requestPermission()) === 'granted';
};

/** The push worker stores the push service's last answer; 400 to 403 mean that it rejects the subscription. */
const wasRejected = (lastStatus: number | null | undefined) => !!lastStatus && lastStatus >= 400 && lastStatus <= 403;
