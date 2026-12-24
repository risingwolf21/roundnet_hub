import { Button } from '@/components/ui/button';
import { useGrants } from '@/features/auth/GrantsContext';
import { Has } from '@/hooks/useGrants';
import {
  Ban,
  CalendarCheck,
  CalendarClock,
  Hourglass,
  Megaphone,
  MousePointerClick,
  Share2,
  ThumbsUp,
  Volleyball,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Tip, Topic } from './HelpParts';

/** How to answer events, and what the tabs of an event page show. */
export const EventsTopic = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Topic id="events">
      <Tip icon={ThumbsUp} title={t('help.events.answer.title')}>
        {t('help.events.answer.description')}
      </Tip>
      <Has perm="event.signup.trainer">
        <Tip icon={Megaphone} title={t('help.events.trainer.title')}>
          {t('help.events.trainer.description')}
        </Tip>
      </Has>
      <Tip icon={CalendarClock} title={t('help.events.window.title')}>
        {t('help.events.window.description')}
      </Tip>
      <Tip icon={MousePointerClick} title={t('help.events.request.title')}>
        {t('help.events.request.description')}
      </Tip>
      <Tip icon={Hourglass} title={t('help.events.waitingList.title')}>
        {t('help.events.waitingList.description')}
      </Tip>
      <Tip icon={Ban} title={t('help.events.cancelled.title')}>
        {t('help.events.cancelled.description')}
      </Tip>
      <Tip icon={CalendarCheck} title={t('help.events.calendar.title')}>
        {t('help.events.calendar.description')}
      </Tip>

      <EventTabs />
      <Tip icon={Share2} title={t('help.events.share.title')}>
        {t('help.events.share.description')}
      </Tip>
      <Button variant="secondary" size="lg" className="w-full" onClick={() => navigate('/training/list')}>
        <Volleyball />
        {t('help.events.action')}
      </Button>
    </Topic>
  );
};

const EventTabs = () => {
  const { t } = useTranslation();
  const { hasFeat } = useGrants();
  const tabs = [
    { tab: t('events.information.tabInformation'), text: t('help.events.tabs.details') },
    { tab: t('events.information.tabAttendance'), text: t('help.events.tabs.people') },
    { tab: t('events.bringItems.tab'), text: t('help.events.tabs.bring') },
    { tab: t('events.information.tabComments'), text: t('help.events.tabs.chat') },
    ...(hasFeat('games') ? [{ tab: t('events.information.tabMatches'), text: t('help.events.tabs.matches') }] : []),
  ];
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <p className="text-sm font-semibold">{t('help.events.pageTitle')}</p>
      <dl className="flex flex-col divide-y rounded-lg border">
        {tabs.map(({ tab, text }) => (
          <div key={tab} className="flex flex-col gap-0.5 px-3 py-2.5">
            <dt className="text-sm font-medium">{tab}</dt>
            <dd className="text-xs text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
