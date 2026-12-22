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
import { pickDistinctColor } from '@/features/groups/groupColor';
import { Has } from '@/hooks/useGrants';
import { useCreateGroupMutation, useUpdateGroupMutation } from '@/tanstack/groups';
import { GroupWithUserRole, UserWithGroups } from '@/types/supabaseTypes';
import { formatDateToDatabase } from '@/utils';
import { captureException } from '@sentry/react';
import { Pencil, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GroupAccessPicker } from './GroupAccessPicker';

type CreateOrUpdateGroupDialogProps = {
  group?: Group;
  user: UserWithGroups;
};

// Applies to the name and the description.
const MIN_TEXT_LENGTH = 6;
const isTooShort = (text: string) => text.length < MIN_TEXT_LENGTH;

/** Creates a group, or edits `payload.group`. Closes with the saved group, null after an error, or 'closed'. */
export const CreateOrUpdateGroupDialog = ({
  payload,
  open,
  onClose,
}: DialogProps<CreateOrUpdateGroupDialogProps, GroupWithUserRole | null | 'closed'>) => {
  const { t } = useTranslation();
  const { user, group: savedGroup } = payload;
  const mainGroups = user.groups.filter((group) => group.parent_group === null);
  // Colours of the groups this user can see, so that a new group gets a different one.
  const usedColors = user.groups.map((group) => (group as { color?: string }).color);

  const [form, setForm] = useState<Group>(() => savedGroup ?? newGroup(mainGroups, usedColors));
  const [submitted, setSubmitted] = useState(false);
  const change = (changes: Partial<Group>) => setForm((current) => ({ ...current, ...changes }));

  const createGroup = useCreateGroupMutation();
  const updateGroup = useUpdateGroupMutation(savedGroup?.id);

  const parentName = form.parent_group
    ? (mainGroups.find((group) => group.id === form.parent_group)?.name ?? t('groups.parentGroup'))
    : undefined;

  const closeWith = (group: Group) => onClose({ ...group, user_role: 'admin' });

  const save = () => {
    setSubmitted(true);
    if (isTooShort(form.name) || isTooShort(form.description)) return;

    if (savedGroup) {
      updateGroup.mutate(
        { group: form },
        {
          onSuccess: closeWith,
          onError: (error) => {
            captureException(error);
            onClose(null);
          },
        }
      );
    } else {
      createGroup.mutate(
        { group: { ...form, created_at: formatDateToDatabase(new Date()) }, user },
        { onSuccess: closeWith }
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose('closed')}>
      <DialogContent variant={'fullscreen'}>
        <DialogHeader variant={'appbar'}>
          <DialogTitle className={'flex-1'}>{savedGroup ? t('groups.edit') : t('groups.create')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="gap-3 bg-muted/30">
          <FormSection icon={Pencil} title={t('groups.basics')}>
            <Has perm={'groups.manage.admin'}>
              {mainGroups.length > 0 && (
                <ParentGroupField
                  mainGroups={mainGroups}
                  value={form.parent_group}
                  onChange={(parentGroup) => change({ parent_group: parentGroup })}
                />
              )}
            </Has>
            <TextField
              id="group-name"
              label={t('groups.nameLabel')}
              placeholder={t('groups.namePlaceholder')}
              value={form.name}
              onChange={(name) => change({ name })}
              error={submitted && isTooShort(form.name) && t('groups.nameTooShort')}
            />
            <TextField
              id="group-description"
              label={t('groups.descriptionLabel')}
              placeholder={t('costs.description')}
              value={form.description}
              onChange={(description) => change({ description })}
              error={submitted && isTooShort(form.description) && t('groups.descriptionTooShort')}
            />
            <ColorField value={form.color} onChange={(color) => change({ color })} usedColors={usedColors} />
          </FormSection>

          <FormSection icon={Users} title={t('groups.access.title')}>
            <GroupAccessPicker value={form.access} onChange={(access) => change({ access })} parentName={parentName} />
          </FormSection>
        </DialogBody>
        <DialogFooter variant={'fullscreen'}>
          <Button disabled={createGroup.isPending || updateGroup.isPending} onClick={save}>
            {savedGroup ? t('groups.save') : t('groups.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const newGroup = (mainGroups: { id: string }[], usedColors: (string | undefined)[]): Group => ({
  id: '',
  created_at: '',
  name: '',
  description: '',
  color: pickDistinctColor(usedColors),
  access: 'request',
  parent_group: mainGroups.length === 1 ? mainGroups[0].id : null,
});

/** Makes the group a subgroup of a main group, or a main group itself. */
const ParentGroupField = ({
  mainGroups,
  value,
  onChange,
}: {
  mainGroups: { id: string; name: string }[];
  value: string | null;
  onChange: (parentGroup: string | null) => void;
}) => {
  const { t } = useTranslation();

  return (
    <Field className="w-full">
      <FieldLabel>{t('groups.parentGroup')}</FieldLabel>
      <Select
        items={mainGroups.map((group) => ({ label: group.name, value: group.id }))}
        value={value ?? 'none'}
        onValueChange={(selected) => onChange(selected === 'none' ? null : selected)}
        disabled={mainGroups.length === 1}
      >
        <SelectTrigger className={'w-full'}>
          <SelectValue placeholder={t('groups.group')} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {mainGroups.map((group) => (
              <SelectItem key={group.id} value={group.id}>
                {group.name}
              </SelectItem>
            ))}
            <SelectItem value={'none'}>{t('groups.newParentGroup')}</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
};

const TextField = ({
  id,
  label,
  placeholder,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  error: string | false;
}) => (
  <Field>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <Input
      id={id}
      className="w-full"
      aria-invalid={!!error}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
    {error && <FieldHint error>{error}</FieldHint>}
  </Field>
);

const ColorField = ({
  value,
  onChange,
  usedColors,
}: {
  value: string;
  onChange: (color: string) => void;
  usedColors: (string | undefined)[];
}) => {
  const { t } = useTranslation();

  return (
    <Field>
      <FieldLabel>{t('groups.colorLabel')}</FieldLabel>
      <div className="flex w-full items-center gap-2">
        <Input
          className="w-full"
          placeholder={t('common.color')}
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <Button type="button" variant="outline" onClick={() => onChange(pickDistinctColor([...usedColors, value]))}>
          {t('groups.newColor')}
        </Button>
      </div>
      <FieldDescription>{t('groups.colorHint')}</FieldDescription>
    </Field>
  );
};
