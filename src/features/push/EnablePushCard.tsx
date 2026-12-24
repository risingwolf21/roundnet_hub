import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { usePushOnThisDevice } from '@/features/profile/tabs/notifications/usePushOnThisDevice';
import { Bell, BellOff, BellRing, ChevronRight, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import useLocalStorageState from 'use-local-storage-state';
import { isPushSupported, PUSH_OPTED_OUT_KEY } from './pushSubscription';

/**
 * Home page card for people who don't get pushes on this device: a button that turns them on, or the way to the
 * instructions when the device blocks them. Hidden for good once closed or after turning push off in the profile.
 */
export const EnablePushCard = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const push = usePushOnThisDevice();
  const [dismissed, setDismissed] = useLocalStorageState('push:homeCardDismissed', { defaultValue: false });
  const dismiss = () => setDismissed(true);

  if (dismissed || !isPushSupported() || localStorage.getItem(PUSH_OPTED_OUT_KEY)) return null;

  if (push.permission === 'denied') {
    return (
      <HintCard
        icon={<BellOff className="size-4" />}
        iconColor="bg-warning/10 text-warning"
        title={t('pwa.push.blockedTitle')}
        description={t('pwa.push.blockedDescription')}
        onDismiss={dismiss}
      >
        <Button variant="secondary" size="lg" className="w-full" onClick={() => navigate('/user/notifications')}>
          {t('pwa.push.blockedAction')}
          <ChevronRight />
        </Button>
      </HintCard>
    );
  }

  // Allowed: WebPushKeeper keeps the device registered. The card only stays while turning on runs or after it failed.
  if (push.permission === 'granted' && !push.busy && !push.error) return null;

  const turnOn = async () => {
    const worked = await push.turnOn();
    if (worked && Notification.permission === 'granted') toast.success(t('pwa.push.enabled'));
    // Someone who has just said no doesn't need to hear that notifications are blocked.
    if (Notification.permission === 'denied') dismiss();
  };

  return (
    <HintCard
      icon={<Bell className="size-4" />}
      iconColor="bg-primary/10 text-primary"
      title={t('pwa.push.title')}
      description={t('pwa.push.description')}
      onDismiss={dismiss}
    >
      {push.error && <p className="text-xs text-destructive">{t('pwa.push.error')}</p>}
      <Button size="lg" className="w-full" disabled={push.busy} onClick={turnOn}>
        {push.busy ? <Spinner /> : <BellRing />}
        {t('pwa.push.action')}
      </Button>
    </HintCard>
  );
};

type HintCardProps = {
  icon: ReactNode;
  iconColor: string;
  title: string;
  description: string;
  onDismiss: () => void;
  children: ReactNode;
};

const HintCard = ({ icon, iconColor, title, description, onDismiss, children }: HintCardProps) => {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <header className="flex items-center gap-2 text-sm font-semibold">
        <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${iconColor}`}>{icon}</span>
        <span className="min-w-0 flex-1">{title}</span>
        <Button
          variant="ghost"
          size="icon-lg"
          className="-my-2 -mr-2 shrink-0"
          aria-label={t('pwa.push.dismiss')}
          onClick={onDismiss}
        >
          <X />
        </Button>
      </header>
      <p className="text-xs text-muted-foreground">{description}</p>
      {children}
    </section>
  );
};
