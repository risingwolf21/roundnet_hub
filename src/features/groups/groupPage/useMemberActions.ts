import { useDialogs } from '@/contexts/DialogsProvider';
import { errorReason } from '@/lib/userError';
import { useAddUsersMutation, useChangeUserRoleMutation, useRemoveUsersMutation } from '@/tanstack/groups';
import { captureException } from '@sentry/react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

export type MemberActions = ReturnType<typeof useMemberActions>;

/**
 * Adds and removes members and changes their role, with a message for the result. Used by the screens and handed
 * down to the rows: a row can disappear while its change is being saved, and its message would be lost with it.
 */
export const useMemberActions = (group: Group) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const addUsers = useAddUsersMutation(group);
  const removeUsers = useRemoveUsersMutation(group);
  const changeUserRole = useChangeUserRoleMutation();

  const addMembers = (users: User[]) =>
    addUsers.mutate(
      { newUsers: users },
      {
        onSuccess: () => toast.success(t('groups.usersAdded', { count: users.length, group: group.name })),
        onError: (error) => {
          toast.error(t('groups.usersAddError', { group: group.name, error: errorReason(error) }));
          captureException(error);
        },
      }
    );

  const removeMembers = async (users: User[], question: string, onRemoved?: () => void) => {
    const confirmed = await dialogs.confirm(question, {
      okText: t('groups.remove'),
      cancelText: t('common.cancel'),
    });
    if (!confirmed) return;

    removeUsers.mutate(
      { users },
      {
        onSuccess: () => {
          toast.success(t('groups.usersRemoved', { count: users.length, group: group.name }));
          onRemoved?.();
        },
        onError: (error) => {
          toast.error(t('groups.usersRemoveError', { group: group.name, error: errorReason(error) }));
          captureException(error);
        },
      }
    );
  };

  const changeRole = async (user: User, newRole: GroupRole, question: string) => {
    const confirmed = await dialogs.confirm(question, {
      okText: t('common.confirm'),
      cancelText: t('common.cancel'),
    });
    if (!confirmed) return;

    changeUserRole.mutate(
      { group, user, new_role: newRole },
      {
        onSuccess: () => toast.success(t('groups.roleChanged')),
        onError: (error) => {
          captureException(error);
          toast.error(t('groups.roleChangeError', { error: errorReason(error) }));
        },
      }
    );
  };

  return { addMembers, removeMembers, changeRole, isRemoving: removeUsers.isPending };
};
