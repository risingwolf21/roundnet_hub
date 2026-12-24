import { ListSkeleton } from '@/components/list/ListParts';
import { useGrants } from '@/features/auth/GrantsContext';
import { useGroups } from '@/tanstack/groups';
import { useExpiredTrialGroupIds } from '@/tanstack/notifications';
import { isGroupMember } from '@/types/supabaseTypes';
import { Clock, Hourglass, UserPlus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { GroupRow } from './groupList/GroupRow';

/** True once the groups are loaded and the user is in none of them, so there is nothing for them to see yet. */
export const useIsInNoGroup = () => {
  const { data: groups } = useGroups();
  return !!groups && !groups.some(isGroupMember);
};

/**
 * For people without a group: says that a group comes first, with the groups to join.
 * After asking to join it says who still has to answer, and after a trial that the trial is over.
 */
export const JoinGroupFirst = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useGrants();
  const { data: groups = [], isLoading } = useGroups();
  // The end of a trial turns the member into someone who asked to join.
  const { data: expiredTrialGroupIds = [] } = useExpiredTrialGroupIds(user);
  if (isLoading) return <ListSkeleton rows={2} />;

  const waiting = groups.filter((group) => group.user_group_role === 'joinRequested');
  const trialEnded = waiting.filter((group) => expiredTrialGroupIds.includes(group.id));
  const requested = waiting.filter((group) => !expiredTrialGroupIds.includes(group.id));
  const joinable = groups.filter((group) => !group.user_group_role && group.access !== 'hidden');

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      {trialEnded.map((group) => (
        <Message key={group.id} icon={<Clock />} title={t('groups.trialExpiredSheet.title')}>
          {t('groups.trialExpiredSheet.body', { group: group.name })}
        </Message>
      ))}
      {requested.length > 0 && (
        <Message icon={<Hourglass />} title={t('groups.joinFirst.requestedTitle')}>
          {t('groups.joinFirst.requestedText', { groups: requested.map((group) => group.name).join(', ') })}
        </Message>
      )}
      {waiting.length === 0 && (
        <Message icon={<UserPlus />} title={t('groups.joinFirst.title')}>
          {joinable.length > 0 ? t('groups.joinFirst.text') : t('groups.joinFirst.askAdmin')}
        </Message>
      )}
      {joinable.map((group) => (
        <GroupRow
          key={group.id}
          group={group}
          openRequests={0}
          isSelected={false}
          onClick={() => navigate(`/groups/${group.id}`)}
        />
      ))}
    </section>
  );
};

const Message = ({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) => (
  <div className="flex items-start gap-3">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&>svg]:size-5">
      {icon}
    </span>
    <div className="flex flex-col gap-1">
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  </div>
);
