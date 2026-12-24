import { useGrants } from '@/features/auth/GrantsContext';
import { CircleHelp, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { EventsTopic } from './appInformation/EventsTopic';
import { FaqTopic } from './appInformation/FaqTopic';
import { GroupsTopic } from './appInformation/GroupsTopic';
import { TOPIC_ICONS, type TopicId } from './appInformation/HelpParts';
import { InstallTopic } from './appInformation/InstallTopic';
import { MoreTopic, useOtherAreas } from './appInformation/MoreTopic';
import { PushTopic } from './appInformation/PushTopic';
import { StartTopic } from './appInformation/StartTopic';
import { TipsTopic } from './appInformation/TipsTopic';
import { AppBar } from './ui/appbar';
import { Button } from './ui/button';

/**
 * The help page: what the app can do for this user. Every topic is a file in appInformation/; topics about features
 * the user doesn't have are left out.
 */
const AppInformation = () => {
  const { t } = useTranslation();
  const { user, hasFeat } = useGrants();
  const areas = useOtherAreas();
  const hasGroup = (user?.groups.length ?? 0) > 0;
  const hasEvents = hasFeat('events');
  const hasAreas = areas.length > 0;

  const topics = (Object.keys(TOPIC_ICONS) as TopicId[]).filter((id) => {
    if (id === 'events') return hasEvents;
    if (id === 'more') return hasAreas;
    return true;
  });

  return (
    <div className="flex min-h-screen flex-col">
      <AppBar className="!border-b !shadow-sm" title={t('help.title')} user={user} />
      <main className="size-full flex-1 pb-safe-bottom">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-4">
          {!hasGroup && <JoinGroupHint />}
          <Overview topics={topics} />
          <StartTopic />
          <InstallTopic />
          <PushTopic />
          <GroupsTopic />
          {hasEvents && <EventsTopic />}
          {hasAreas && <MoreTopic areas={areas} />}
          <TipsTopic />
          <FaqTopic />
        </div>
      </main>
    </div>
  );
};

/** Without a group there is nothing to see in the app, so this comes first. */
const JoinGroupHint = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Users className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t('help.noGroup.title')}</p>
          <p className="text-xs text-muted-foreground">{t('help.noGroup.description')}</p>
        </div>
      </div>
      <Button size="lg" className="w-full" onClick={() => navigate('/groups/list')}>
        {t('help.noGroup.action')}
      </Button>
    </section>
  );
};

/** Name and version of the app, and buttons that scroll to the topics. */
const Overview = ({ topics }: { topics: TopicId[] }) => {
  const { t } = useTranslation();
  const jump = (id: TopicId) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <CircleHelp className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold">{import.meta.env.VITE_WEBSITE_NAME}</h1>
          {import.meta.env.VITE_APP_VERSION && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {t('help.version', { version: import.meta.env.VITE_APP_VERSION })}
            </p>
          )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t('help.intro', { app: import.meta.env.VITE_WEBSITE_NAME })}</p>
      <nav className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={t('help.title')}>
        {topics.map((id) => {
          const Icon = TOPIC_ICONS[id];
          return (
            <Button
              key={id}
              variant="outline"
              className="h-auto min-h-10 justify-start whitespace-normal px-3 py-2 text-left"
              onClick={() => jump(id)}
            >
              <Icon className="text-muted-foreground" />
              <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{t(`help.topics.${id}`)}</span>
            </Button>
          );
        })}
      </nav>
    </section>
  );
};

export default AppInformation;
