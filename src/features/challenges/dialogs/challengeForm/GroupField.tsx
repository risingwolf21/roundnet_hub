import { Field, FieldLabel } from '@/components/ui/field';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDialogs } from '@/contexts/DialogsProvider';
import { CreateOrUpdateGroupDialog } from '@/features/groups/dialogs/CreateOrUpdateGroupDialog';
import type { useGroups } from '@/tanstack/groups';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** The group whose members take part. Only groups the user is admin of can be picked. */
export const GroupField = ({
  user,
  groups,
  value,
  onChange,
}: {
  user: UserWithGroups;
  groups: NonNullable<ReturnType<typeof useGroups>['data']>;
  value: string;
  onChange: (groupId: string) => void;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();

  const pick = async (picked: string | null) => {
    if (!picked) return;
    if (picked !== 'create') {
      onChange(picked);
      return;
    }
    const created = await dialogs.open(CreateOrUpdateGroupDialog, { user });
    if (created && created !== 'closed') onChange(created.id);
    else toast.error(t('challenge.dialog.noGroupCreated'));
  };

  return (
    <Field>
      <FieldLabel htmlFor="challenge-group">{t('challenge.dialog.groupLabel')}</FieldLabel>
      <Select id="challenge-group" value={value || 'none'} onValueChange={pick}>
        <SelectTrigger>
          <SelectValue placeholder={t('challenge.dialog.groupPlaceholder')} className="text-base">
            {groups.find((group) => group.id === value)?.name}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {groups
              .filter((group) => group.user_group_role === 'admin')
              .map((group) => (
                <SelectItem key={group.id} value={group.id}>
                  {group.name}
                </SelectItem>
              ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
};
