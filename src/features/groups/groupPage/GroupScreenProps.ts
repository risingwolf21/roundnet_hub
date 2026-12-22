import { GroupWithMyRole } from '@/types/supabaseTypes';
import { UseQueryResult } from '@tanstack/react-query';

/** Both screens of the group page get the same loaded data. */
export type GroupScreenProps = {
  group: GroupWithMyRole;
  membersQuery: UseQueryResult<GroupUsers[]>;
  onRefresh: () => void;
};
