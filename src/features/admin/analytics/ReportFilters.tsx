import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useAnalyticsTableOptions } from '@/tanstack/admin';
import { useGroup } from '@/tanstack/groups';
import { ChevronRight, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const ChallengeSelect = ({ value, onChange }: { value: string | null; onChange: (id: string) => void }) => {
  const { t } = useTranslation();
  const { data: challenges = [] } = useAnalyticsTableOptions('challenge', 'name');

  return (
    <Field>
      <FieldLabel htmlFor="analytics-challenge">{t('admin.analytics.selectChallenge')}</FieldLabel>
      <Select id="analytics-challenge" value={value ?? undefined} onValueChange={(id) => id && onChange(id as string)}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={t('admin.analytics.selectChallenge')} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {challenges.map((challenge: any) => (
              <SelectItem key={challenge.id} value={challenge.id.toString()}>
                {challenge.name}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
};

/** Limits a report to one group; null = all groups. */
export const GroupFilter = ({
  groupId,
  onChange,
}: {
  groupId: string | null;
  onChange: (id: string | null) => void;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { data: group } = useGroup(groupId ?? undefined);

  return (
    <Field>
      <FieldLabel htmlFor="analytics-group">{t('admin.analytics.group')}</FieldLabel>
      <div className="flex gap-2">
        <Button
          id="analytics-group"
          variant="outline"
          className="min-w-0 flex-1 justify-between font-normal"
          onClick={async () => {
            const result = await dialogs.selectGroup([], groupId);
            if (result) onChange(result.id);
          }}
        >
          <span className="truncate">{groupId ? (group?.name ?? '…') : t('admin.analytics.allGroups')}</span>
          <ChevronRight className="text-muted-foreground" />
        </Button>
        {groupId && (
          <Button
            variant="outline"
            size="icon-lg"
            aria-label={t('admin.analytics.allGroups')}
            onClick={() => onChange(null)}
          >
            <X />
          </Button>
        )}
      </div>
    </Field>
  );
};
