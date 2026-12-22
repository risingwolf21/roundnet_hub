import { Has } from '@/hooks/useGrants';
import { pickDistinctColor } from '@/features/groups/groupColor';
import { useCreateGroupMutation, useUpdateGroupMutation } from '@/tanstack/groups';
import { Tables } from '@/types/supabase-generated.types';
import { GroupWithUserRole, UserWithGroups } from '@/types/supabaseTypes';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DialogProps } from '@/contexts/DialogsProvider';
import { FieldHint, FormSection } from '@/features/events/dialogs/EventFormParts';
import { formatDateToDatabase } from '@/utils';
import { captureException } from '@sentry/react';
import { Pencil, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GroupAccessPicker } from './GroupAccessPicker';

type CreateOrUpdateGroupDialogProps = {
  group?: Group;
  user: UserWithGroups;
};

export const CreateOrUpdateGroupDialog = ({
  payload,
  open,
  onClose,
}: DialogProps<CreateOrUpdateGroupDialogProps, GroupWithUserRole | null | 'closed'>) => {
  const { t } = useTranslation();
  const usersParentGroups = payload.user.groups.filter((x) => x.parent_group === null);
  // Colours already in use (across the groups this user can see) so a new group gets a distinct one.
  const existingColors = payload.user.groups.map((g) => (g as { color?: string }).color);
  const [data, setData] = useState<Tables<'event_group'>>(
    () =>
      payload.group ?? {
        name: '',
        description: '',
        id: '',
        created_at: '',
        color: pickDistinctColor(existingColors),
        access: 'request',
        parent_group: usersParentGroups.length === 1 ? usersParentGroups[0].id : null,
      }
  );
  const [submitted, setSubmitted] = useState(false);
  const nameError = data.name.length < 6;
  const descriptionError = data.description.length < 6;
  const parentName = data.parent_group
    ? (usersParentGroups.find((x) => x.id === data.parent_group)?.name ?? t('groups.parentGroup'))
    : undefined;
  const createGroup = useCreateGroupMutation();
  const updateGroup = useUpdateGroupMutation(payload.group?.id);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose('closed')}>
      <DialogContent variant={'fullscreen'}>
        <DialogHeader variant={'appbar'}>
          <DialogTitle className={'flex-1'}>{data.id === '' ? t('groups.create') : t('groups.edit')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="gap-3 bg-muted/30">
          <FormSection icon={Pencil} title={t('groups.basics')}>
            <Has perm={'groups.manage.admin'}>
              {usersParentGroups.length > 0 && (
                <Field className="w-full">
                  <FieldLabel>{t('groups.parentGroup')}</FieldLabel>
                  <Select
                    items={usersParentGroups.map((x) => ({ label: x.name, value: x.id }))}
                    value={data.parent_group ?? 'none'}
                    onValueChange={(val) =>
                      setData({
                        ...data,
                        parent_group: val === 'none' ? null : val,
                      })
                    }
                    disabled={usersParentGroups.length === 1}
                  >
                    <SelectTrigger className={'w-full'}>
                      <SelectValue placeholder={t('groups.group')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {usersParentGroups.map((x) => (
                          <SelectItem key={x.id} value={x.id}>
                            {x.name}
                          </SelectItem>
                        ))}
                        <SelectItem value={'none'}>{t('groups.newParentGroup')}</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </Has>
            <Field>
              <FieldLabel htmlFor="group-name">{t('groups.nameLabel')}</FieldLabel>
              <Input
                id="group-name"
                className="w-full"
                aria-invalid={submitted && nameError}
                placeholder={t('groups.namePlaceholder')}
                value={data.name}
                onChange={(e) => setData({ ...data, name: e.target.value })}
              />
              {submitted && nameError && <FieldHint error>{t('groups.nameTooShort')}</FieldHint>}
            </Field>

            <Field>
              <FieldLabel htmlFor="group-description">{t('groups.descriptionLabel')}</FieldLabel>
              <Input
                id="group-description"
                className="w-full"
                aria-invalid={submitted && descriptionError}
                placeholder={t('costs.description')}
                value={data.description}
                onChange={(e) => setData({ ...data, description: e.target.value })}
              />
              {submitted && descriptionError && <FieldHint error>{t('groups.descriptionTooShort')}</FieldHint>}
            </Field>

            <Field>
              <FieldLabel>{t('groups.colorLabel')}</FieldLabel>
              <div className="flex w-full items-center gap-2">
                <Input
                  className="w-full"
                  placeholder={t('common.color')}
                  type="color"
                  value={data.color}
                  onChange={(e) => setData({ ...data, color: e.target.value })}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setData((d) => ({ ...d, color: pickDistinctColor([...existingColors, d.color]) }))}
                >
                  {t('groups.newColor')}
                </Button>
              </div>
              <FieldDescription>{t('groups.colorHint')}</FieldDescription>
            </Field>
          </FormSection>

          <FormSection icon={Users} title={t('groups.access.title')}>
            <GroupAccessPicker
              value={data.access}
              onChange={(access) => setData({ ...data, access })}
              parentName={parentName}
            />
          </FormSection>
        </DialogBody>
        <DialogFooter variant={'fullscreen'}>
          <Button
            disabled={createGroup.isPending || updateGroup.isPending}
            onClick={() => {
              setSubmitted(true);
              if (nameError || descriptionError) return;

              if (data.id === '') {
                createGroup.mutate(
                  {
                    group: {
                      name: data.name,
                      description: data.description,
                      access: data.access,
                      color: data.color,
                      created_at: formatDateToDatabase(new Date()),
                      parent_group: data.parent_group,
                    },
                    user: payload.user,
                  },
                  {
                    onSuccess: (data) => onClose({ ...data, user_role: 'admin' }),
                  }
                );
              } else {
                updateGroup.mutate(
                  { group: data },
                  {
                    onError: (e) => {
                      captureException(e);
                      onClose(null);
                    },
                    onSuccess: (data) => {
                      onClose({ ...data, user_role: 'admin' });
                    },
                  }
                );
              }
            }}
          >
            {data.id === '' ? t('groups.create') : t('groups.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
