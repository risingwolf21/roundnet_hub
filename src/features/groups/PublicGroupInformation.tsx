import { useGroup, useGroupAllUsers } from '@/tanstack/groups';
import { useParams } from 'react-router';
import { GroupMembersScreen } from './groupPage/GroupMembersScreen';
import { GroupOverview } from './groupPage/GroupOverview';
import { GroupNotFound, GroupPageSkeleton } from './groupPage/GroupPageStates';

/**
 * The page of one group: the overview (GroupOverview), or with `screen="members"` the full member list
 * (GroupMembersScreen). Both show people with MemberRow; who may do what is decided in groupMembers.ts.
 */
const PublicGroupInformation = ({ screen = 'overview' }: { screen?: 'overview' | 'members' }) => {
  const { groupId } = useParams();
  const { data: group, error, isLoading, refetch: refetchGroup } = useGroup(groupId);
  const membersQuery = useGroupAllUsers(groupId);

  if (isLoading) return <GroupPageSkeleton />;
  if (error || !group) return <GroupNotFound />;

  const onRefresh = () => {
    membersQuery.refetch();
    refetchGroup();
  };
  const Screen = screen === 'members' ? GroupMembersScreen : GroupOverview;
  return <Screen group={group} membersQuery={membersQuery} onRefresh={onRefresh} />;
};

export default PublicGroupInformation;
