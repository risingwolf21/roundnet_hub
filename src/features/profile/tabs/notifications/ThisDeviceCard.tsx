import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { getDeviceId } from '@/hooks/useDeviceId';
import { iOS } from '@/utils';
import { AlertTriangle, BellOff, BellRing, Info, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Section } from './Section';
import type { PushOnThisDevice } from './usePushOnThisDevice';

/** Turns pushes on this device on and off, and helps when they don't work. */
export const ThisDeviceCard = ({ push }: { push: PushOnThisDevice }) => {
  const { t } = useTranslation();
  const blocked = push.permission === 'denied';
  const status = useStatus(push);

  return (
    <Section
      icon={push.active ? BellRing : BellOff}
      title={t('profile.notifications.thisDevice')}
      badge={<Badge variant={status.badge}>{status.label}</Badge>}
    >
      <label htmlFor="push-this-device" className="flex cursor-pointer items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{t('profile.notifications.pushOnThisDevice')}</div>
          <div className="text-xs text-muted-foreground">{status.text}</div>
        </div>
        {push.busy ? (
          <Spinner />
        ) : (
          <Switch
            id="push-this-device"
            checked={push.active}
            disabled={blocked}
            onCheckedChange={(on) => (on ? push.turnOn() : push.turnOff())}
          />
        )}
      </label>

      {!push.active && <InstallHint />}
      {blocked && (
        <Alert variant="warning">
          <AlertTriangle />
          <AlertDescription>{t('profile.notifications.deniedAlert')}</AlertDescription>
        </Alert>
      )}
      {push.error && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertDescription>{push.error}</AlertDescription>
        </Alert>
      )}
      {push.active && <ReconnectRow busy={push.busy} onReconnect={push.reconnect} />}

      <div className="text-xs text-muted-foreground">
        {t('profile.notifications.device')}{' '}
        <code className="rounded bg-muted px-1.5 py-0.5">{getDeviceId().slice(0, 8)}</code>
      </div>
    </Section>
  );
};

const useStatus = ({ active, permission }: PushOnThisDevice) => {
  const { t } = useTranslation();
  if (active) {
    return {
      badge: 'success',
      label: t('profile.notifications.statusOn'),
      text: t('profile.notifications.statusOnDescription'),
    } as const;
  }
  if (permission === 'denied') {
    return {
      badge: 'warning',
      label: t('profile.notifications.statusBlocked'),
      text: t('profile.notifications.statusBlockedDescription'),
    } as const;
  }
  return {
    badge: 'secondary',
    label: t('profile.notifications.statusOff'),
    text: t('profile.notifications.statusOffDescription'),
  } as const;
};

/** Phones only get pushes from the installed app. */
const InstallHint = () => {
  const { t } = useTranslation();
  const isInstalled = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  if (isInstalled) return null;
  return (
    <Alert variant="info">
      <Info />
      <AlertDescription>
        {iOS ? t('profile.notifications.installHintIos') : t('profile.notifications.installHintAndroid')}
      </AlertDescription>
    </Alert>
  );
};

const ReconnectRow = ({ busy, onReconnect }: { busy: boolean; onReconnect: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 border-t pt-4">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{t('profile.notifications.noPushesArriving')}</div>
        <div className="text-xs text-muted-foreground">{t('profile.notifications.rebindDescription')}</div>
      </div>
      <Button variant="outline" size="sm" onClick={onReconnect} disabled={busy}>
        <RefreshCw />
        {t('profile.notifications.rebind')}
      </Button>
    </div>
  );
};
