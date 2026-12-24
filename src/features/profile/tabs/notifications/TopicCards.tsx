import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useNotificationTags, useNotificationTopics, useUpdateNotificationPreferences } from '@/tanstack/notifications';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { Bell, CalendarIcon, type LucideIcon, Megaphone, Swords, Trophy, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Section } from './Section';

type Category = {
  key: string;
  /** The kinds of topics this card shows. */
  scopes: string[];
  label: string;
  icon: LucideIcon;
};

const CATEGORIES: Category[] = [
  {
    key: 'announcement',
    scopes: ['announcement'],
    label: 'profile.notifications.categoryAnnouncements',
    icon: Megaphone,
  },
  { key: 'event', scopes: ['event'], label: 'profile.notifications.categoryEvents', icon: CalendarIcon },
  { key: 'challenge', scopes: ['challenge'], label: 'profile.notifications.categoryChallenges', icon: Trophy },
  { key: 'game', scopes: ['game'], label: 'profile.notifications.categoryGames', icon: Swords },
  { key: 'group', scopes: ['group'], label: 'profile.notifications.categoryGroups', icon: Users },
  { key: 'other', scopes: ['item', 'payment', 'shop'], label: 'profile.notifications.categoryOther', icon: Bell },
];

type Topic = NonNullable<ReturnType<typeof useNotificationTopics>['data']>[number];

/** What the person wants to be notified about, on all their devices: one card per category. */
export const TopicCards = ({ user }: { user: UserWithGroups }) => {
  const { t } = useTranslation();
  const { data: tags = [], isLoading } = useNotificationTags(user);
  const { data: topics = [] } = useNotificationTopics();
  const updatePreferences = useUpdateNotificationPreferences(user);

  if (topics.length === 0) return null;

  // The optimistic update appends, so the newest entry for a topic wins. Rows for a single
  // event or series (scope_id set) belong to the event page, not to these global switches.
  const isEnabled = (topic: Topic) =>
    tags.findLast((tag) => tag.topic === topic.topic && !tag.scope_id)?.enabled ?? topic.default_enabled ?? true;

  return (
    <>
      <p className="px-1 pt-2 text-xs text-muted-foreground">{t('profile.notifications.topicsHint')}</p>
      {categoriesOf(topics).map((category) => (
        <CategoryCard
          key={category.key}
          category={category}
          topics={topics.filter((topic) => category.scopes.includes(scopeOf(topic)))}
          isEnabled={isEnabled}
          isLoading={isLoading}
          onChange={(topic, enabled) =>
            updatePreferences.mutate({ topic: topic.topic, enabled, scopeType: topic.scope_type })
          }
        />
      ))}
    </>
  );
};

const scopeOf = (topic: Topic) => topic.scope_type ?? 'other';

/** The categories that have topics. A new kind of topic that no category lists yet gets its own card. */
const categoriesOf = (topics: Topic[]): Category[] => {
  const scopes = [...new Set(topics.map(scopeOf))];
  const known = CATEGORIES.filter((category) => category.scopes.some((scope) => scopes.includes(scope)));
  const unknown = scopes
    .filter((scope) => !CATEGORIES.some((category) => category.scopes.includes(scope)))
    .map((scope) => ({ key: scope, scopes: [scope], label: scope, icon: Bell }));
  return [...known, ...unknown];
};

const CategoryCard = ({
  category,
  topics,
  isEnabled,
  isLoading,
  onChange,
}: {
  category: Category;
  topics: Topic[];
  isEnabled: (topic: Topic) => boolean;
  isLoading: boolean;
  onChange: (topic: Topic, enabled: boolean) => void;
}) => {
  const { t } = useTranslation();
  const enabledCount = topics.filter(isEnabled).length;
  return (
    <Section
      icon={category.icon}
      title={t(category.label)}
      badge={
        <Badge variant={enabledCount === 0 ? 'secondary' : 'outline'}>
          {t('profile.notifications.enabledCount', { count: enabledCount, total: topics.length })}
        </Badge>
      }
    >
      {topics.map((topic) => (
        <label key={topic.topic} htmlFor={`switch-${topic.topic}`} className="flex cursor-pointer items-center gap-3">
          <div className="min-w-0 flex-1 text-sm font-medium">
            {t(`profile.notifications.topics.${topic.topic.replaceAll('.', '_')}`, {
              defaultValue: topic.description ?? topic.topic,
            })}
          </div>
          {isLoading ? (
            <Spinner />
          ) : (
            <Switch
              id={`switch-${topic.topic}`}
              checked={isEnabled(topic)}
              onCheckedChange={(enabled) => onChange(topic, enabled)}
            />
          )}
        </label>
      ))}
    </Section>
  );
};
