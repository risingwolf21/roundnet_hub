import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { DialogProps } from '@/contexts/DialogsProvider';
import { useGroups } from '@/tanstack/groups';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CategoryFields } from './challengeForm/CategoryFields';
import { DateRow } from './challengeForm/DateRow';
import { GroupField } from './challengeForm/GroupField';
import { LimitRow, SwitchRow } from './challengeForm/SettingRows';

type CreateChallengePayload = {
  user: UserWithGroups;
  challenge?: Challenge | null;
};

const MIN_TEXT_LENGTH = 6;

const EMPTY_CHALLENGE: Challenge = {
  name: '',
  automated: false,
  description: '',
  id: '',
  created_at: '',
  end_date: null,
  start_date: null,
  group: '',
  max_points_per_week: null,
  max_points_per_day: 1,
  category_enabled: false,
  comments_enabled: false,
  show_all_members: false,
  category_options: [],
};

/** Creates or edits a challenge. Only returns the entered values; the opener saves them. */
export const CreateOrUpdateChallengeDialog = ({
  payload: { user, challenge },
  open,
  onClose,
}: DialogProps<CreateChallengePayload, Challenge | null>) => {
  const { t } = useTranslation();
  const { data: groups = [] } = useGroups();
  const [data, setData] = useState<Challenge>(challenge ?? EMPTY_CHALLENGE);
  const change = (changes: Partial<Challenge>) => setData((previous) => ({ ...previous, ...changes }));

  /** What is missing, or null when the challenge can be saved. */
  const problem = () => {
    if (!groups.some((group) => group.id === data.group)) return t('challenge.dialog.groupRequired');
    if (data.name.length < MIN_TEXT_LENGTH) return t('challenge.dialog.nameTooShort');
    if (data.description.length < MIN_TEXT_LENGTH) return t('challenge.dialog.descriptionTooShort');
    return null;
  };

  const submit = () => {
    const text = problem();
    if (text) toast.warning(text);
    else onClose(data);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="drawer" className="flex flex-col max-h-[95dvh]">
        <DialogHeader className="p-4 pb-2 border-b text-left">
          <DialogTitle>{challenge ? t('challenge.dialog.titleUpdate') : t('challenge.dialog.titleCreate')}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4 gap-4 flex flex-col no-scrollbar">
          <Field>
            <FieldLabel htmlFor="challenge-title">{t('challenge.dialog.nameLabel')}</FieldLabel>
            <Input id="challenge-title" value={data.name} onChange={(event) => change({ name: event.target.value })} />
          </Field>
          <Field>
            <FieldLabel htmlFor="challenge-description">{t('challenge.dialog.descriptionLabel')}</FieldLabel>
            <Textarea
              id="challenge-description"
              value={data.description}
              onChange={(event) => change({ description: event.target.value })}
            />
          </Field>
          <GroupField user={user} groups={groups} value={data.group} onChange={(group) => change({ group })} />

          <div className="text-sm font-semibold">{t('challenge.dialog.optionalSettings')}</div>
          <LimitRow
            title={t('challenge.dialog.maxPointsPerWeek')}
            value={data.max_points_per_week}
            onChange={(max_points_per_week) => change({ max_points_per_week })}
          />
          <LimitRow
            title={t('challenge.dialog.maxPointsPerDay')}
            value={data.max_points_per_day}
            onChange={(max_points_per_day) => change({ max_points_per_day })}
          />
          <DateRow
            title={t('challenge.dialog.startDate')}
            value={data.start_date}
            onChange={(start_date) => change({ start_date })}
          />
          <DateRow
            title={t('challenge.dialog.endDate')}
            value={data.end_date}
            onChange={(end_date) => change({ end_date })}
          />
          <SwitchRow
            id="switch-all-members"
            title={t('challenge.dialog.showAllMembers')}
            checked={data.show_all_members}
            onChange={(show_all_members) => change({ show_all_members })}
          />
          <SwitchRow
            id="switch-comments_enabled"
            title={t('challenge.dialog.commentsEnabled')}
            checked={data.comments_enabled}
            onChange={(comments_enabled) => change({ comments_enabled })}
          />
          <SwitchRow
            id="switch-category_enabled"
            title={t('challenge.dialog.categoriesEnabled')}
            checked={data.category_enabled}
            onChange={(category_enabled) => change({ category_enabled })}
          />
          {data.category_enabled && (
            <CategoryFields
              categories={data.category_options}
              onChange={(category_options) => change({ category_options })}
            />
          )}
        </div>
        <DialogFooter className="m-0 p-4 pt-2 border-t mt-auto">
          <Button onClick={submit}>{challenge ? t('challenge.dialog.update') : t('challenge.dialog.create')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
