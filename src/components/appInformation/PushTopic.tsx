import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { iOS } from '@/utils';
import { Bell, BellOff, Inbox, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Tip, Topic } from './HelpParts';
import { pushState } from './pushState';

const PUSH_BADGE = {
  granted: 'success',
  denied: 'error',
  default: 'secondary',
  off: 'secondary',
  unsupported: 'outline',
} as const;

/** Whether pushes arrive on this device, and how to turn them on or off. */
export const PushTopic = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const push = pushState();
  return (
    <Topic id="push">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">{t('help.push.statusLabel')}</p>
          <Badge variant={PUSH_BADGE[push]} className="shrink-0">
            {t(`help.push.status.${push}`)}
          </Badge>
        </div>
        {push === 'denied' && <p className="text-xs text-muted-foreground">{t('help.push.deniedHint')}</p>}
        {push === 'unsupported' && <p className="text-xs text-muted-foreground">{t('help.push.unsupportedHint')}</p>}
      </div>
      <Tip icon={Bell} title={t('help.push.enable.title')}>
        {t('help.push.enable.description')}
      </Tip>
      {iOS && (
        <Tip icon={Smartphone} title={t('help.push.ios.title')}>
          {t('help.push.ios.description')}
        </Tip>
      )}
      <Tip icon={BellOff} title={t('help.push.off.title')}>
        {t('help.push.off.description')}
      </Tip>
      <Tip icon={Inbox} title={t('help.push.inbox.title')}>
        {t('help.push.inbox.description')}
      </Tip>
      <Button variant="secondary" size="lg" className="w-full" onClick={() => navigate('/user')}>
        {t('help.push.action')}
      </Button>
    </Topic>
  );
};
