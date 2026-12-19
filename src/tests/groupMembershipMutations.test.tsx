import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { testQueryClient, repo } = vi.hoisted(() => ({
  testQueryClient: { current: null as unknown as QueryClient },
  repo: { declineJoinRequest: vi.fn(), addUsersToGroup: vi.fn() },
}));

vi.mock('@/lib/queryClient', () => ({
  get queryClient() {
    return testQueryClient.current;
  },
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/repository/GroupsRepository', () => ({ GroupsRepository: repo }));

import { groupKeys, useAddUsersMutation, useDeclineRequestMutation } from '@/tanstack/groups';
import { GroupWithUserMappings } from '@/types/supabaseTypes';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={testQueryClient.current}>{children}</QueryClientProvider>
);

const group = { id: 'group-1' } as Group;
const asker = { id: 'user-1' } as User;
const member = { id: 'user-2' } as User;

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

describe('useDeclineRequestMutation', () => {
  beforeEach(() => {
    testQueryClient.current = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    repo.declineJoinRequest.mockReset();
  });

  test('optimistically removes only the declined request', async () => {
    const pending = deferred();
    repo.declineJoinRequest.mockReturnValue(pending.promise);
    testQueryClient.current.setQueryData<GroupWithUserMappings>(groupKeys.single(group.id), {
      id: group.id,
      users: [
        { user: asker, map: { group: group.id, user: asker.id, role: 'joinRequested' } },
        { user: member, map: { group: group.id, user: member.id, role: 'user' } },
      ],
    } as unknown as GroupWithUserMappings);
    testQueryClient.current.setQueryData<GroupUserMapping[]>(groupKeys.joinRequested(), [
      { group: group.id, user: asker.id, role: 'joinRequested' },
      { group: 'group-2', user: asker.id, role: 'joinRequested' },
      { group: group.id, user: 'user-3', role: 'joinRequested' },
    ] as GroupUserMapping[]);

    const { result } = renderHook(() => useDeclineRequestMutation(group), { wrapper });
    let mutation!: Promise<unknown>;
    act(() => {
      mutation = result.current.mutateAsync(asker);
    });

    await vi.waitFor(() => expect(repo.declineJoinRequest).toHaveBeenCalledWith(group.id, asker.id));
    const users = testQueryClient.current.getQueryData<GroupWithUserMappings>(groupKeys.single(group.id))!.users;
    expect(users.map((x) => x.user.id)).toEqual([member.id]);
    expect(
      testQueryClient.current.getQueryData<GroupUserMapping[]>(groupKeys.joinRequested())!.map((x) => `${x.group}/${x.user}`)
    ).toEqual(['group-2/user-1', 'group-1/user-3']);

    pending.resolve();
    await act(() => mutation);
  });
});

describe('useAddUsersMutation', () => {
  beforeEach(() => {
    testQueryClient.current = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    repo.addUsersToGroup.mockReset();
  });

  test('adds the users through the repository', async () => {
    repo.addUsersToGroup.mockResolvedValue([]);
    const { result } = renderHook(() => useAddUsersMutation(group), { wrapper });

    await act(() => result.current.mutateAsync({ newUsers: [asker, member] }));

    expect(repo.addUsersToGroup).toHaveBeenCalledWith(group.id, [asker.id, member.id]);
  });
});
