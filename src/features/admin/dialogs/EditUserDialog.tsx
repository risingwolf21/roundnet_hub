import { FormEvent, useState } from 'react';
import { groupSideBar } from '@/components/list/ListParts';
import { UserWithGroups } from '../../../types/supabaseTypes';

import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { DialogProps } from '@/contexts/DialogsProvider';
import { AdminUsersRepository, PushDevice, UserEdited } from '@/repository/AdminUsersRepository';
import { captureException } from '@sentry/react';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { StartLevel } from '@/lib/startLevels';
import { StartLevelSelect } from '@/features/games/StartLevelSelect';
import { Has } from '@/hooks/useGrants';
import { errorReason } from '@/lib/userError';
import { useAdminSetStartLevel } from '@/tanstack/games';
import { usePlayer } from '@/tanstack/player_data';

type EditUserDialogProps = {
  user: UserWithGroups;
  pushDevices?: PushDevice[];
};

/** games.admin corrects the start level a player without an RG index starts from (replays their matches). */
const StartLevelField = ({ user }: { user: UserWithGroups }) => {
  const { t } = useTranslation();
  const { data: player } = usePlayer(user);
  const setStartLevel = useAdminSetStartLevel();
  if (!player?.player) return null;
  return (
    <Field>
      <FieldLabel htmlFor="admin-start-level">{t('admin.users.startLevel')}</FieldLabel>
      <StartLevelSelect
        id="admin-start-level"
        value={player.start_level as StartLevel | null}
        disabled={setStartLevel.isPending}
        onChange={(level) =>
          setStartLevel.mutateAsync({ playerId: player.player!, level }).then(
            () => toast.success(t('admin.users.startLevelSaved')),
            (error) => toast.error(t('admin.users.startLevelError', { error: errorReason(error) }))
          )
        }
      />
      <p className="text-xs text-muted-foreground">{t('admin.users.startLevelHint')}</p>
    </Field>
  );
};

/** The edit form: inside the dialog on phones, in the side panel of the user list on wide screens. */
export const EditUserForm = ({
  user,
  pushDevices,
  onSave,
}: EditUserDialogProps & { onSave: (result: UserEdited) => void }) => {
  const { t, i18n } = useTranslation();
  const [password, setPassword] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    onSave({
      userId: user.id,
      displayName: data.get('displayName'),
    } as UserEdited);
  };

  return (
    <form noValidate onSubmit={handleSubmit}>
      <div className="no-scrollbar overflow-y-auto flex flex-col gap-4">
        <Field key={'displayName'}>
          <FieldLabel htmlFor="displayName">{t('profile.account.displayName')}</FieldLabel>
          <Input
            id="displayName"
            name="displayName"
            defaultValue={user?.displayName ? user.displayName : ''}
            required
          />
        </Field>

        <Field key={'email'}>
          <FieldLabel htmlFor="email">{t('admin.users.email')}</FieldLabel>
          <Input id="email" name="email" defaultValue={user?.email} disabled />
        </Field>

        <Field key={'password'}>
          <FieldLabel htmlFor="password">{t('admin.users.password')}</FieldLabel>
          <div className="flex flex-row gap-2">
            <Input
              className="flex-1"
              id="password"
              name="password"
              placeholder={t('profile.password.title')}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <Button
              className={'flex-shrink'}
              variant={'outline'}
              onClick={async () => {
                try {
                  await AdminUsersRepository.resetUserPassword(user.id, password, i18n.resolvedLanguage ?? 'de');
                  toast.success(t('admin.users.passwordResetSuccess'));
                  setPassword('');
                } catch (error: any) {
                  captureException(error);
                  toast.error(t('admin.users.passwordResetError', { error: error.message }));
                }
              }}
            >
              {t('common.save')}
            </Button>
          </div>
        </Field>

        <Has perm="games.admin">
          <StartLevelField user={user} />
        </Has>

        <div className="flex flex-col gap-4">
          <div className="text-base font-semibold">{t('navigation.groups')}</div>
          {user.groups.map((group) => (
            <Item
              key={group.id}
              variant={'outline'}
              className={groupSideBar(group.color).className}
              style={groupSideBar(group.color).style}
            >
              <div className="w-full h-full flex flex-row justify-between gap-4 py-1 text-sm">
                <ItemContent>
                  <ItemTitle>{group.name}</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <ChevronRight />
                </ItemActions>
              </div>
            </Item>
          ))}
        </div>

        {pushDevices && (
          <div className="flex flex-col gap-4">
            <div className="text-base font-semibold">{t('admin.users.pushSection')}</div>
            {pushDevices.length === 0 && (
              <div className="text-sm text-muted-foreground">{t('admin.users.pushNone')}</div>
            )}
            {pushDevices.map((device) => (
              <Item key={`${device.platform}-${device.last_seen}`} variant={'outline'}>
                <ItemContent>
                  <ItemTitle>
                    {t(`admin.users.platform.${device.platform ?? 'unknown'}`, {
                      defaultValue: t('admin.users.platform.unknown'),
                    })}
                  </ItemTitle>
                  <ItemDescription>
                    {t('admin.users.deviceLastSeen', { date: new Date(device.last_seen) })}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </div>
        )}
      </div>

      {/* The form had an onSubmit handler but no submit button (the password "Speichern" is
          type="button" and with several inputs Enter does not submit), so name changes could
          never be saved. */}
      <Button type="submit" className="w-full mt-4">
        {t('admin.users.saveChanges')}
      </Button>
    </form>
  );
};

const EditUserDialog = ({
  open,
  onClose,
  payload: { user, pushDevices },
}: DialogProps<EditUserDialogProps, UserEdited | null>) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant={'fullscreen'}>
        <DialogHeader variant={'appbar'}>
          <DialogTitle className="flex-1">{t('admin.users.edit')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody>
          <EditUserForm user={user} pushDevices={pushDevices} onSave={onClose} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
};

export default EditUserDialog;
