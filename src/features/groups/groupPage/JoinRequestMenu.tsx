import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { errorReason } from '@/lib/userError';
import { useChangeUserRoleMutation, useDeclineRequestMutation } from '@/tanstack/groups';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** Lets an admin decline a join request, or accept it as a member or a trial member. */
export const JoinRequestMenu = ({ group, user }: { group: Group; user: User }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const declineRequest = useDeclineRequestMutation(group);
  const changeUserRole = useChangeUserRoleMutation();

  const decline = async () => {
    const confirmed = await dialogs.confirm(t('groups.confirmDecline'), {
      okText: t('groups.decline'),
      cancelText: t('common.cancel'),
    });
    if (!confirmed) return;

    declineRequest.mutate(user, {
      onSuccess: () => toast.success(t('groups.requestDeclined')),
      onError: (error) => toast.error(t('groups.requestDeclineError', { error: errorReason(error) })),
    });
  };

  const acceptAs = async (newRole: 'user' | 'trial', question: string) => {
    const confirmed = await dialogs.confirm(question, {
      okText: t('groups.accept'),
      cancelText: t('common.cancel'),
    });
    if (!confirmed) return;

    changeUserRole.mutate(
      { user, group, new_role: newRole },
      {
        onSuccess: () => toast.success(t('groups.requestAccepted')),
        onError: (error) => toast.error(t('groups.requestAcceptError', { error: errorReason(error) })),
      }
    );
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm">
            {t('groups.manageRequest')}
          </Button>
        }
      />
      <DropdownMenuContent className="w-full">
        <DropdownMenuItem variant="destructive" className="text-sm" onClick={decline}>
          <XCircle className="size-4 mr-2" />
          {t('groups.decline')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-sm" onClick={() => acceptAs('user', t('groups.confirmAcceptRequest'))}>
          <CheckCircle2 className="size-4 mr-2" />
          {t('groups.accept')}
        </DropdownMenuItem>
        <Has feat="events.trials">
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-sm" onClick={() => acceptAs('trial', t('groups.confirmAcceptTrialUser'))}>
            <CheckCircle2 className="size-4 mr-2" />
            {t('groups.trialUser')}
          </DropdownMenuItem>
        </Has>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
