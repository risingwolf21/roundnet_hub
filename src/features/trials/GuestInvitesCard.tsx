import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { FormSection } from '@/features/events/dialogs/EventFormParts';
import type { NewTrialInvite, TrialInvite } from '@/repository/TrialRepository';
import {
  useCreateTrialInvite,
  useDeactivateTrialInvite,
  useGroupAllowsGuests,
  useTrialInvites,
} from '@/tanstack/trials';
import { captureException } from '@sentry/react';
import { Info, Link2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { InviteRow } from './guestInvites/InviteRow';
import { NewInviteForm } from './guestInvites/NewInviteForm';
import { shareInvite } from './guestInvites/shareInvite';

/** Group admins create and manage the invite links guests use to start a trial. */
export const GuestInvitesCard = ({ group }: { group: Group }) => {
  const { t } = useTranslation();
  const { data: allowed, isLoading } = useGroupAllowsGuests(group.id);
  if (isLoading) return null;
  if (allowed) return <GuestInvites group={group} />;

  // The admin has the feature through another group or a direct grant, but links only work in a
  // group that has it itself: say so instead of offering a button the database refuses.
  return (
    <FormSection icon={Link2} title={t('trials.links.title')}>
      <Alert variant="info">
        <Info />
        <AlertDescription>{t('trials.links.notEnabled', { group: group.name })}</AlertDescription>
      </Alert>
    </FormSection>
  );
};

const GuestInvites = ({ group }: { group: Group }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { data: invites = [], isLoading, isError, refetch } = useTrialInvites(group.id);
  const createInvite = useCreateTrialInvite();
  const deactivate = useDeactivateTrialInvite(group.id);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const create = (settings: Omit<NewTrialInvite, 'group'>) =>
    createInvite.mutate(
      { group: group.id, ...settings },
      {
        onSuccess: (invite) => {
          setIsFormOpen(false);
          toast.success(t('trials.links.created'));
          void shareInvite(invite, group.name);
        },
        onError: (error) => {
          captureException(error);
          toast.error(t('trials.links.createFailed'));
        },
      }
    );

  const turnOff = async (invite: TrialInvite) => {
    const confirmed = await dialogs.confirm(t('trials.links.deactivateConfirm'), {
      okText: t('trials.links.deactivate'),
      cancelText: t('common.cancel'),
    });
    if (!confirmed) return;
    deactivate.mutate(invite.id, {
      onSuccess: () => toast.success(t('trials.links.deactivated')),
      onError: (error) => {
        captureException(error);
        toast.error(t('trials.links.deactivateFailed'));
      },
    });
  };

  return (
    <FormSection icon={Link2} title={t('trials.links.title')}>
      <p className="-mt-2 text-xs text-muted-foreground">{t('trials.links.description')}</p>

      {isFormOpen ? (
        <NewInviteForm creating={createInvite.isPending} onCancel={() => setIsFormOpen(false)} onCreate={create} />
      ) : (
        <Button variant="outline" className="w-full" onClick={() => setIsFormOpen(true)}>
          <Plus />
          {t('trials.links.new')}
        </Button>
      )}

      {isLoading && (
        <div className="flex justify-center py-2">
          <Spinner />
        </div>
      )}
      {isError && (
        <div className="flex items-center justify-between gap-3 text-sm text-destructive">
          {t('trials.links.loadFailed')}
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {!isLoading && !isError && invites.length === 0 && !isFormOpen && (
        <p className="text-center text-xs text-muted-foreground">{t('trials.links.empty')}</p>
      )}

      {invites.length > 0 && (
        <div className="flex flex-col gap-2">
          {invites.map((invite) => (
            <InviteRow
              key={invite.id}
              invite={invite}
              turningOff={deactivate.isPending && deactivate.variables === invite.id}
              onShare={() => shareInvite(invite, group.name)}
              onTurnOff={() => turnOff(invite)}
            />
          ))}
        </div>
      )}
    </FormSection>
  );
};
