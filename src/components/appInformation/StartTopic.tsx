import { useGrants } from '@/features/auth/GrantsContext';
import { isInstalled } from '@/features/pwa/installPrompt';
import { useTranslation } from 'react-i18next';
import { Steps, Topic } from './HelpParts';
import { pushState } from './pushState';

/** The first steps, with a check at those already done. */
export const StartTopic = () => {
  const { t } = useTranslation();
  const { user, hasFeat } = useGrants();
  const hasGroup = (user?.groups.length ?? 0) > 0;
  return (
    <Topic id="start">
      <Steps
        doneLabel={t('help.start.done')}
        steps={[
          { title: t('help.start.groups.title'), text: t('help.start.groups.description'), done: hasGroup },
          { title: t('help.start.install.title'), text: t('help.start.install.description'), done: isInstalled() },
          {
            title: t('help.start.push.title'),
            text: t('help.start.push.description'),
            done: pushState() === 'granted',
          },
          ...(hasFeat('events')
            ? [{ title: t('help.start.events.title'), text: t('help.start.events.description') }]
            : []),
        ]}
      />
    </Topic>
  );
};
