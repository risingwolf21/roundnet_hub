import { DangerZone } from '@/components/DangerZone';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { errorReason } from '@/lib/userError';
import { useLeaveGroupMutation } from '@/tanstack/groups';
import { captureException } from '@sentry/react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';

/** Lets a member leave. The only admin can't, because the group would be left without one. */
export const LeaveGroupSection = ({ group, isOnlyAdmin }: { group: Group; isOnlyAdmin: boolean }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const { user, refetchUserGrants } = useGrants();
  const leaveGroup = useLeaveGroupMutation();

  const handleLeave = async () => {
    const confirmed = await dialogs.confirm(t('groups.leaveConfirm', { group: group.name }), {
      okText: t('groups.leave'),
      cancelText: t('common.cancel'),
    });
    if (!confirmed) return;

    leaveGroup.mutate(
      { group, user },
      {
        onSuccess: () => {
          toast.success(t('groups.left', { group: group.name }));
          refetchUserGrants();
          navigate('/groups/list', { replace: true });
        },
        onError: (error) => {
          captureException(error);
          toast.error(t('groups.leaveError', { error: errorReason(error) }));
        },
      }
    );
  };

  if (isOnlyAdmin) {
    return (
      <Alert variant="info">
        <ShieldCheck />
        <AlertDescription>{t('groups.lastAdminHint')}</AlertDescription>
      </Alert>
    );
  }
  return (
    <DangerZone
      description={t('groups.leaveDescription')}
      actionLabel={t('groups.leave')}
      icon={<LogOut />}
      loading={leaveGroup.isPending}
      onAction={handleLeave}
    />
  );
};
