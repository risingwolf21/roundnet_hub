import { useGrants } from '@/features/auth/GrantsContext';
import { Button } from '@/components/ui/button';
import { useJoinGroup } from '@/tanstack/groups';
import { captureException } from '@sentry/react';
import { UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** Joins an open group or sends a request; nothing for a hidden group, whose admins add people themselves. */
export const JoinGroupButton = ({ group, fullWidth = false }: { group: Group; fullWidth?: boolean }) => {
  const { t } = useTranslation();
  const { user, refetchUserGrants } = useGrants();
  const isRequest = group.access === 'request';
  const joinGroup = useJoinGroup(group.id, user, isRequest ? 'joinRequested' : 'user');

  if (!isRequest && group.access !== 'open') return null;

  const getLabel = () => {
    if (joinGroup.isPending) return t('groups.joining');
    if (!isRequest) return t('groups.join');
    // The small button in the list only has room for one word.
    return fullWidth ? t('groups.requestToJoin') : t('groups.requests');
  };

  return (
    <Button
      variant={fullWidth ? 'default' : 'outline'}
      className={fullWidth ? 'w-full' : undefined}
      disabled={joinGroup.isPending}
      onClick={(event) => {
        event.stopPropagation();
        joinGroup.mutate(undefined, {
          onError: (error) => {
            captureException(error);
            toast.error(t('groups.joinError'));
          },
          onSuccess: () => refetchUserGrants(),
        });
      }}
    >
      <UserPlus className="size-4" />
      {getLabel()}
    </Button>
  );
};
