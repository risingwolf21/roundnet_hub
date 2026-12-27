import { queryClient } from '@/lib/queryClient';
import { AdminDrinksRepository } from '@/repository/AdminDrinksRepository';
import { AdminUsersRepository, AuditFilter, RpcName, UserEdited } from '@/repository/AdminUsersRepository';
import { fetchChangelog } from '@/repository/ChangelogRepository';
import { FullPayment, UserWithGroups } from '@/types/supabaseTypes';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';

export type { RpcName };

export const adminKeys = {
  all: ['admin'] as const,
  users: () => [...adminKeys.all, 'users'] as const,
  pushDevices: () => [...adminKeys.all, 'pushDevices'] as const,
  history: () => [...adminKeys.all, 'history'] as const,
  payments: {
    list: () => [...adminKeys.all, 'payments', 'list'] as const,
  },
  simpleUsers: () => [...adminKeys.all, 'simpleUsers'] as const,
  logs: (pageKey: string, filterKey: string, sortKey: string) =>
    [...adminKeys.all, 'logs', pageKey, filterKey, sortKey] as const,
  analytics: (rpc: string, from: string, to: string) => [...adminKeys.all, 'analytics', rpc, from, to],
  unlinkedPlayers: () => [...adminKeys.all, 'unlinkedPlayers'],
  tableOptions: (table: string) => [...adminKeys.all, 'tableOptions', table],
  changelog: () => [...adminKeys.all, 'changelog'] as const,
  auditLog: (filter: AuditFilter) => [...adminKeys.all, 'auditLog', filter] as const,
};

export const useInfiniteAuditLog = (filter: AuditFilter) =>
  useInfiniteQuery({
    queryKey: adminKeys.auditLog(filter),
    queryFn: ({ pageParam }) => AdminUsersRepository.fetchAuditLog(filter, pageParam),
    getNextPageParam: (lastPage) => lastPage.nextBefore,
    initialPageParam: undefined as number | undefined,
  });

export const useChangelog = () =>
  useQuery({
    queryKey: adminKeys.changelog(),
    queryFn: fetchChangelog,
    // The screen shows the error itself, with a retry button.
    meta: { suppressErrorToast: true },
  });

export const useUnlinkedPlayers = () =>
  useQuery({
    queryKey: adminKeys.unlinkedPlayers(),
    queryFn: () => AdminUsersRepository.fetchUnlinkedPlayers(),
  });

export const useAdminAnalytics = (rpc: RpcName | undefined, params: Record<string, any>, enabled: boolean = true) =>
  useQuery({
    queryKey: ['admin', 'analytics', rpc, params],
    enabled: !!rpc && enabled,
    queryFn: async () => {
      if (!rpc) return [];
      return AdminUsersRepository.runAnalytics(rpc, params);
    },
  });

export const useAnalyticsTableOptions = (
  table: Parameters<typeof AdminUsersRepository.fetchTableOptions>[0],
  labelField: string = 'name'
) =>
  useQuery({
    queryKey: adminKeys.tableOptions(table),
    queryFn: () => AdminUsersRepository.fetchTableOptions(table, labelField),
  });

export const useAllUsersAsAdmin = () =>
  useQuery<UserWithGroups[]>({
    queryKey: adminKeys.users(),
    queryFn: () => AdminUsersRepository.fetchAllUsersWithGroups(),
  });

export const useAdminPushDevices = () =>
  useQuery({
    queryKey: adminKeys.pushDevices(),
    queryFn: () => AdminUsersRepository.fetchPushDevices(),
  });

export const useInfiniteDrinkHistory = () =>
  useInfiniteQuery({
    queryKey: adminKeys.history(),
    queryFn: AdminDrinksRepository.fetchAdminHistory,
    getNextPageParam: (lastPage) => lastPage.nextPage,
    initialPageParam: 0,
  });

export const useAllPayments = (enabled = true) =>
  useQuery<FullPayment[]>({
    queryKey: adminKeys.payments.list(),
    enabled,
    queryFn: () => AdminUsersRepository.fetchOpenPayments(),
  });

export const useConfirmPaymentMutation = () =>
  useMutation({
    mutationFn: async ({ payment }: { payment: FullPayment }) => {
      return AdminUsersRepository.confirmPayment(payment?.user?.id);
    },
    onMutate: async ({ payment }) => {
      await queryClient.cancelQueries({ queryKey: adminKeys.payments.list() });

      const previousPayments = queryClient.getQueryData<FullPayment[]>(adminKeys.payments.list());

      if (previousPayments) {
        const newPayments = previousPayments.map((existing) => {
          if (existing.user === payment.user.id) {
            return {
              ...existing,
              paymentState: 'Fulfilled' as PaymentState,
            };
          }
          return existing;
        });
        queryClient.setQueryData(adminKeys.payments.list(), newPayments);
      }

      return { previousPayments };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousPayments) {
        queryClient.setQueryData(['payments', 'admin'], context.previousPayments);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.payments.list() });
    },
  });

export const useUpdateUserMutation = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: ({ update }: { update: UserEdited }) => {
      return AdminUsersRepository.updateUser(update);
    },
    onMutate: async ({ update }) => {
      await queryClient.cancelQueries({ queryKey: adminKeys.users() });

      const previousUsers = queryClient.getQueryData<UserWithGroups[]>(adminKeys.users());

      if (previousUsers) {
        const newUsers = previousUsers.map((user) => {
          if (user.id === update.userId) {
            return {
              ...user,
              displayName: update.displayName,
            };
          }
          return user;
        });
        queryClient.setQueryData(adminKeys.users(), newUsers);
      }

      return { previousUsers };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousUsers) {
        queryClient.setQueryData(adminKeys.users(), context.previousUsers);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.users() });
    },
  });
