import { queryClient } from '@/lib/queryClient';
import { AdminUsersRepository } from '@/repository/AdminUsersRepository';
import { GroupsRepository } from '@/repository/GroupsRepository';
import { TablesUpdate } from '@/types/supabase-generated.types';
import { FullUserMapping, GroupWithUserMappings } from '@/types/supabaseTypes';
import { captureException } from '@sentry/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { authKeys } from './auth';
import { eventKeys } from './events';

export const groupKeys = {
  all: ['groups'] as const,
  joinRequested: () => [...groupKeys.all, 'joinRequested'] as const,
  single: (groupId?: string) => [...groupKeys.all, groupId] as const,
  users: (groupId?: string) => [...groupKeys.all, groupId, 'users'] as const,
  singleForRole: (groupId: string, role: string) => [...groupKeys.all, groupId, role] as const,
};

// Group membership decides which events are visible (RLS) and which grants a user has.
const invalidateMembershipDependents = () => {
  queryClient.invalidateQueries({ queryKey: eventKeys.all });
  queryClient.invalidateQueries({ queryKey: authKeys.all });
};

export const useRequestedUsersPerGroup = (me: User) =>
  useQuery<GroupUserMapping[]>({
    queryKey: groupKeys.joinRequested(),
    queryFn: () => GroupsRepository.fetchRequestedUsers(me.id),
  });

export const useGroups = () =>
  useQuery<GroupWithUserMappings[]>({
    queryKey: groupKeys.all,
    queryFn: GroupsRepository.fetchGroups,
  });

export const useGroup = (groupId?: string) =>
  useQuery<GroupWithUserMappings | null>({
    queryKey: groupKeys.single(groupId),
    enabled: !!groupId,
    queryFn: () => GroupsRepository.fetchSingleGroupWithUsers(groupId),
  });

export const useGroupAllUsers = (groupId?: string) =>
  useQuery<GroupUsers[]>({
    queryKey: groupKeys.users(groupId!),
    enabled: !!groupId,
    queryFn: () => GroupsRepository.fetchGroupUsers(groupId!),
  });

export const useJoinGroup = (groupId: string, user: User, role: 'user' | 'admin' | 'joinRequested') =>
  useMutation({
    mutationFn: async () => {
      const result = await GroupsRepository.addUserToGroup(groupId, user.id, role).catch((error) => {
        // 23505 = unique_violation: the user already has a mapping for this group (e.g. the page showed stale data).
        // Joining is then a no-op; onSuccess refetches the real membership.
        if (error?.code === '23505') return { error: null, data: null };
        throw error;
      });

      if (result.error) {
        throw result.error;
      }
      return result.data;
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: groupKeys.single(groupId) });
      await queryClient.cancelQueries({ queryKey: groupKeys.all });
      await queryClient.cancelQueries({ queryKey: groupKeys.joinRequested() });

      const prevGroup = queryClient.getQueryData<GroupWithUserMappings | null>(groupKeys.single(groupId));
      const prevGroups = queryClient.getQueryData<GroupWithUserMappings[]>(groupKeys.all);

      if (prevGroup) {
        const newGroup = {
          ...prevGroup,
          users: [
            ...prevGroup.users,
            {
              user: user,
              map: {
                group: groupId,
                role: role,
                user: user.id,
              },
            },
          ],
        };
        queryClient.setQueryData(groupKeys.single(groupId), newGroup);
      }

      if (prevGroups) {
        const newGroups = prevGroups.map((group) =>
          group.id === groupId
            ? {
              ...group,
              users: [
                ...group.users,
                {
                  user: user,
                  map: {
                    group: groupId,
                    role: role,
                    user: user.id,
                  },
                },
              ],
            }
            : group
        );
        queryClient.setQueryData(groupKeys.all, newGroups);
      }

      return { prevGroup, prevGroups };
    },
    onError: (error, _vars, context) => {
      captureException(error, {
        extra: {
          ...error,
        },
        tags: { type: 'JoinGroup', scope: 'groups' },
      });
      queryClient.setQueryData(groupKeys.single(groupId), context?.prevGroup);
      queryClient.setQueryData(groupKeys.all, context?.prevGroups);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupKeys.single(groupId) });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      invalidateMembershipDependents();
    },
  });

export const useLeaveGroupMutation = () =>
  useMutation({
    mutationFn: async ({ group, user }: { group: Group; user: User }) => {
      return GroupsRepository.removeUserFromGroup(group.id, user.id);
    },
    onMutate: async ({ group }) => {
      await queryClient.cancelQueries({ queryKey: groupKeys.single(group.id) });
      await queryClient.cancelQueries({ queryKey: groupKeys.all });

      const prevGroup = queryClient.getQueryData<GroupWithUserMappings | null>(groupKeys.single(group.id));
      const prevGroups = queryClient.getQueryData<GroupWithUserMappings[]>(groupKeys.all);
      if (prevGroups) {
        const newGroups = prevGroups.filter((x) => x.id !== group.id);
        queryClient.setQueryData(['groups'], newGroups);
      }

      return { prevGroup, prevGroups };
    },
    onError: (error, variables, context) => {
      captureException(error, {
        extra: {
          ...variables,
          ...error,
        },
        tags: { type: 'LeaveGroup', scope: 'groups' },
      });
      queryClient.setQueryData(groupKeys.single(variables.group.id), context?.prevGroup);
      queryClient.setQueryData(groupKeys.all, context?.prevGroups);
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: groupKeys.single(vars.group.id) });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      invalidateMembershipDependents();
    },
  });

export const useChangeUserRoleMutation = () =>
  useMutation({
    mutationFn: async ({ group, user, new_role }: { group: Group; user: User; new_role: GroupRole }) => {
      return GroupsRepository.updateUserRole(group.id, user.id, new_role);
    },
    onMutate: async ({ group, user, new_role }) => {
      await queryClient.cancelQueries({ queryKey: groupKeys.single(group.id) });
      await queryClient.cancelQueries({ queryKey: groupKeys.all });

      const prevGroup = queryClient.getQueryData<GroupWithUserMappings | null>(groupKeys.single(group.id));
      const prevGroups = queryClient.getQueryData<GroupWithUserMappings[]>(groupKeys.all);
      if (prevGroups) {
        const newGroups = prevGroups.map((x) => {
          if (x.id === group.id) {
            return {
              ...x,
              users: x.users.map((y: FullUserMapping) => {
                if (y.user.id === user.id) {
                  return {
                    ...y,
                    map: {
                      group: group.id,
                      role: new_role,
                      user: user.id,
                    },
                  } as FullUserMapping;
                }
                return y;
              }),
            };
          }
          return x;
        });
        queryClient.setQueryData(groupKeys.all, newGroups);
      }

      if (prevGroup) {
        const newGroup = {
          ...prevGroup,
          users: prevGroup.users.map((y: FullUserMapping) => {
            if (y.user.id === user.id) {
              return {
                ...y,
                map: {
                  group: group.id,
                  role: new_role,
                  user: user.id,
                },
              } as FullUserMapping;
            }
            return y;
          }),
        };
        queryClient.setQueryData(groupKeys.single(group.id), newGroup);
      }

      return { prevGroup, prevGroups };
    },
    onError: (error, variables, context) => {
      captureException(error, {
        extra: {
          ...variables,
          ...error,
        },
        tags: { type: 'ChangeUserRole', scope: 'groups' },
      });
      queryClient.setQueryData(groupKeys.single(variables.group.id), context?.prevGroup);
      queryClient.setQueryData(groupKeys.all, context?.prevGroups);
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: groupKeys.single(vars.group.id) });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      invalidateMembershipDependents();
    },
  });

export const useCreateGroupMutation = () =>
  useMutation({
    mutationFn: async ({ group, user }: { group: Omit<Group, 'id'>; user: User }) => {
      return GroupsRepository.createGroupWithUser(group, user.id);
    },
    onError: (error, variables) => {
      captureException(error, {
        extra: {
          ...variables,
          ...error,
        },
        tags: { type: 'CreateGroup', scope: 'groups' },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
  });

export const useUpdateGroupMutation = (groupId?: string) =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: async ({ group }: { group: TablesUpdate<'event_group'> }) => {
      if (!groupId) throw Error('Group Id is missing');
      return GroupsRepository.updateGroup(groupId, group);
    },
    onMutate: async ({ group }) => {
      await queryClient.cancelQueries({ queryKey: groupKeys.single(groupId) });
      await queryClient.cancelQueries({ queryKey: groupKeys.all });

      const prevGroup = queryClient.getQueryData<GroupWithUserMappings | null>(groupKeys.single(groupId));
      const prevGroups = queryClient.getQueryData<GroupWithUserMappings[]>(groupKeys.all);
      if (prevGroup) {
        const newGroup = {
          ...prevGroup,
          ...group,
        };
        queryClient.setQueryData(groupKeys.single(groupId), newGroup);
      }

      if (prevGroups) {
        const newGroups = prevGroups.map((x) =>
          x.id === groupId
            ? {
              ...x,
              ...group,
            }
            : x
        );
        queryClient.setQueryData(['groups'], newGroups);
      }

      return { prevGroup, prevGroups };
    },
    onError: (error, variables, context) => {
      captureException(error, {
        extra: {
          ...variables,
          ...error,
        },
        tags: { type: 'CreateGroup', scope: 'groups' },
      });
      if (groupId) queryClient.setQueryData(groupKeys.single(groupId), context?.prevGroup);
      queryClient.setQueryData(groupKeys.all, context?.prevGroups);
    },
    onSuccess: () => {
      if (groupId) queryClient.invalidateQueries({ queryKey: groupKeys.single(groupId) });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
  });

export const useAddUsersMutation = (group: Group | null) =>
  useMutation({
    mutationFn: async ({ newUsers }: { newUsers: User[] }) => {
      if (!group) return [];
      return GroupsRepository.addUsersToGroup(group.id, newUsers.map((x) => x.id));
    },
    onMutate: async ({ newUsers }) => {
      if (!group) return null;

      await queryClient.cancelQueries({ queryKey: groupKeys.single(group.id) });

      const previousGroup = queryClient.getQueryData<GroupWithUserMappings>(groupKeys.single(group.id));

      if (previousGroup) {
        queryClient.setQueryData<GroupWithUserMappings>(groupKeys.single(group.id), {
          ...previousGroup,
          users: [
            ...previousGroup.users,
            ...newUsers.map((user) => ({
              user,
              map: { group: group.id, user: user.id, role: 'user' } as GroupUserMapping,
            })),
          ],
        });
      }

      return { previousGroup };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousGroup && group) {
        queryClient.setQueryData(groupKeys.single(group.id), context.previousGroup);
      }
    },
    onSettled: () => {
      if (group) queryClient.invalidateQueries({ queryKey: groupKeys.single(group.id) });
    },
  });

export const useRemoveUsersMutation = (group: Group | null) =>
  useMutation({
    mutationFn: ({ users }: { users: User[] }) => {
      if (!group) return Promise.resolve(null);
      return AdminUsersRepository.removeUsersFromGroup(group, users);
    },
    onMutate: async ({ users }) => {
      if (!group) return null;

      await queryClient.cancelQueries({ queryKey: groupKeys.single(group.id) });

      const previousGroup = queryClient.getQueryData<GroupWithUserMappings>(groupKeys.single(group.id));

      if (previousGroup) {
        const removedIds = users.map((x) => x.id);
        queryClient.setQueryData<GroupWithUserMappings>(groupKeys.single(group.id), {
          ...previousGroup,
          users: previousGroup.users.filter((x) => !removedIds.includes(x.user.id)),
        });
      }

      return { previousGroup };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousGroup && group) {
        queryClient.setQueryData(groupKeys.single(group.id), context.previousGroup);
      }
    },
    onSettled: () => {
      if (group) queryClient.invalidateQueries({ queryKey: groupKeys.single(group.id) });
    },
  });

export const useDeclineRequestMutation = (group: Group | null) =>
  useMutation({
    mutationFn: async (user: User) => {
      if (!group) return;
      await GroupsRepository.declineJoinRequest(group.id, user.id);
    },
    onMutate: async (user: User) => {
      if (!group) return null;

      await queryClient.cancelQueries({ queryKey: groupKeys.single(group.id) });
      await queryClient.cancelQueries({ queryKey: groupKeys.joinRequested() });

      const previousGroup = queryClient.getQueryData<GroupWithUserMappings>(groupKeys.single(group.id));
      const previousRequested = queryClient.getQueryData<GroupUserMapping[]>(groupKeys.joinRequested());
      if (previousGroup) {
        queryClient.setQueryData<GroupWithUserMappings>(groupKeys.single(group.id), {
          ...previousGroup,
          users: previousGroup.users.filter((x: FullUserMapping) => x.user.id !== user.id),
        });
      }

      if (previousRequested) {
        queryClient.setQueryData<GroupUserMapping[]>(
          groupKeys.joinRequested(),
          previousRequested.filter((x) => !(x.user === user.id && x.group === group.id))
        );
      }

      return { previousGroup, previousRequested };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousGroup && group) {
        queryClient.setQueryData(groupKeys.single(group.id), context.previousGroup);
      }
      if (context?.previousRequested) {
        queryClient.setQueryData(groupKeys.joinRequested(), context.previousRequested);
      }
    },
    onSettled: () => {
      if (group) queryClient.invalidateQueries({ queryKey: groupKeys.single(group.id) });
      queryClient.invalidateQueries({ queryKey: groupKeys.joinRequested() });
    },
  });
