import {
  isPushActiveOnThisDevice,
  PUSH_OPTED_OUT_KEY,
  savePushSubscription,
  subscribeToPush,
} from '@/features/push/pushSubscription';
import { NotificationsRepository } from '@/repository/NotificationsRepository';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Whether pushes arrive on this device, and turning them on and off. */
export function usePushOnThisDevice() {
  const { t } = useTranslation();
  const [permission, setPermission] = useState<NotificationPermission>(
    'Notification' in window ? Notification.permission : 'denied'
  );
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    isPushActiveOnThisDevice().then(setSubscribed);
  }, []);

  /** Runs one change, with the spinner while it runs and the error if it fails. Resolves to whether it worked. */
  const run = async (change: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await change();
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** Always makes a new subscription, because an old one may be broken. */
  const subscribe = async () => {
    const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string)?.trim();
    if (!vapidPublicKey) throw new Error(t('profile.notifications.vapidMissing'));
    const { registration, subscription: old } = await currentSubscription();
    if (old) {
      await NotificationsRepository.revokeWebPushSubscription(old.endpoint);
      await old.unsubscribe().catch(() => {});
    }
    await savePushSubscription(await subscribeToPush(registration, vapidPublicKey));
    localStorage.removeItem(PUSH_OPTED_OUT_KEY);
    setSubscribed(true);
  };

  const turnOn = () =>
    run(async () => {
      if (Notification.permission !== 'granted') {
        const answer = await Notification.requestPermission();
        setPermission(answer);
        if (answer !== 'granted') return;
      }
      await subscribe();
    });

  /** For a device that should get pushes but does not: starts over with a new subscription. */
  const reconnect = () => run(subscribe);

  const turnOff = () =>
    run(async () => {
      const { subscription } = await currentSubscription();
      if (subscription) {
        await NotificationsRepository.revokeWebPushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      localStorage.setItem(PUSH_OPTED_OUT_KEY, '1');
      setSubscribed(false);
    });

  return { permission, active: permission === 'granted' && subscribed, busy, error, turnOn, turnOff, reconnect };
}

export type PushOnThisDevice = ReturnType<typeof usePushOnThisDevice>;

const currentSubscription = async () => {
  const registration = await navigator.serviceWorker.ready;
  return { registration, subscription: await registration.pushManager.getSubscription() };
};
