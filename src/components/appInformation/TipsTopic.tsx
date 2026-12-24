import { iOS } from '@/utils';
import { Languages, RefreshCcw, Rocket, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tip, Topic } from './HelpParts';

/** Useful things that are easy to miss. */
export const TipsTopic = () => {
  const { t } = useTranslation();
  return (
    <Topic id="tips">
      <Tip icon={RefreshCcw} title={t('help.tips.pull.title')}>
        {t('help.tips.pull.description')}
      </Tip>
      <Tip icon={RefreshCcw} title={t('help.tips.reload.title')}>
        {t('help.tips.reload.description')}
      </Tip>
      <Tip icon={Rocket} title={t('help.tips.updates.title')}>
        {t('help.tips.updates.description')}
      </Tip>
      {!iOS && (
        <Tip icon={Smartphone} title={t('help.tips.shortcuts.title')}>
          {t('help.tips.shortcuts.description')}
        </Tip>
      )}
      <Tip icon={Languages} title={t('help.tips.language.title')}>
        {t('help.tips.language.description')}
      </Tip>
    </Topic>
  );
};
