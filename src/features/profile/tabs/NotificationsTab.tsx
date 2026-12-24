import type { UserWithGroups } from '@/types/supabaseTypes';
import { BellOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ThisDeviceCard } from './notifications/ThisDeviceCard';
import { TopicCards } from './notifications/TopicCards';
import { usePushOnThisDevice } from './notifications/usePushOnThisDevice';

const isPushSupported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;

/** Pushes on this device, and what the person wants to be notified about. */
export const NotificationsTab = ({ user }: { user: UserWithGroups }) =>
  isPushSupported ? <NotificationSettings user={user} /> : <NotSupported />;

const NotificationSettings = ({ user }: { user: UserWithGroups }) => {
  const push = usePushOnThisDevice();
  return (
    <div className="flex flex-col gap-3">
      <ThisDeviceCard push={push} />
      {push.permission === 'granted' && <TopicCards user={user} />}
    </div>
  );
};

const NotSupported = () => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-4 py-8 text-center">
      <BellOff className="size-10 text-muted-foreground" />
      <div>
        <div className="text-sm font-medium">{t('profile.notifications.notSupported')}</div>
        <div className="mt-1 text-xs text-muted-foreground">{t('profile.notifications.notSupportedDescription')}</div>
      </div>
    </div>
  );
};
