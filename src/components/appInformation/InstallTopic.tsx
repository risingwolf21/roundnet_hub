import { Button } from '@/components/ui/button';
import { isInstalled, promptInstall, useCanInstall } from '@/features/pwa/installPrompt';
import { iOS } from '@/utils';
import { CheckCircle2, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Steps, Topic } from './HelpParts';

/** How to put the app on the home screen, for this kind of device. */
export const InstallTopic = () => (
  <Topic id="install">
    <InstallHelp />
  </Topic>
);

const InstallHelp = () => {
  if (isInstalled()) return <AlreadyInstalled />;
  return iOS ? <InstallOnIos /> : <InstallElsewhere />;
};

const AlreadyInstalled = () => {
  const { t } = useTranslation();
  return (
    <p className="flex items-center gap-2 text-sm">
      <CheckCircle2 className="size-4 shrink-0 text-success" />
      {t('help.install.installed')}
    </p>
  );
};

const InstallOnIos = () => {
  const { t } = useTranslation();
  return (
    <>
      <Steps steps={[1, 2, 3, 4].map((step) => ({ text: t(`help.install.ios.step${step}`) }))} />
      <p className="text-xs text-muted-foreground">{t('help.install.ios.pushNote')}</p>
    </>
  );
};

/** Some browsers can install the app with one tap; the steps are for all others. */
const InstallElsewhere = () => {
  const { t } = useTranslation();
  const canInstall = useCanInstall();
  return (
    <>
      {canInstall && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">{t('help.install.promptHint')}</p>
          <Button size="lg" className="w-full" onClick={promptInstall}>
            <Download />
            {t('pwa.install.action')}
          </Button>
        </div>
      )}
      <Steps steps={[1, 2, 3].map((step) => ({ text: t(`help.install.other.step${step}`) }))} />
    </>
  );
};
