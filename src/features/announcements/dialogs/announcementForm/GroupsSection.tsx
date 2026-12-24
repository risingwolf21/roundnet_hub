import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { FieldHint, FormSection } from '@/features/events/dialogs/EventFormParts';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { useGroups } from '@/tanstack/groups';
import { Info, Plus, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The groups that get the announcement, and how many people that is. Can't be changed once it is sent. */
export const GroupsSection = ({
  groupIds,
  onChange,
  isFixed,
  audience,
  hasError,
}: {
  groupIds: string[];
  onChange: (groupIds: string[]) => void;
  isFixed: boolean;
  audience: number | undefined;
  hasError: boolean;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { hasPerm } = useGrants();

  const addGroup = async () => {
    const group = await dialogs.selectGroup(groupIds, null, { fullMemberOnly: !hasPerm('supabase.admin') });
    if (group) onChange([...groupIds, group.id]);
  };

  return (
    <FormSection icon={Users} title={t('announcements.form.groups')}>
      {isFixed ? (
        <Alert variant="info">
          <Info />
          <AlertDescription>{t('announcements.form.groupsFixed')}</AlertDescription>
        </Alert>
      ) : (
        <p className="-mt-2 text-xs text-muted-foreground">{t('announcements.form.groupsHint')}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {groupIds.map((id) => (
          <GroupChip
            key={id}
            groupId={id}
            onRemove={isFixed ? undefined : () => onChange(groupIds.filter((groupId) => groupId !== id))}
          />
        ))}
        {!isFixed && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn('h-8 rounded-full border-dashed', hasError && 'border-destructive')}
            onClick={addGroup}
          >
            <Plus />
            {t('announcements.form.addGroup')}
          </Button>
        )}
      </div>
      {hasError && <FieldHint error>{t('announcements.form.groupRequired')}</FieldHint>}
      {!isFixed && audience !== undefined && groupIds.length > 0 && (
        <FieldHint>{t('announcements.form.audience', { count: audience })}</FieldHint>
      )}
    </FormSection>
  );
};

const GroupChip = ({ groupId, onRemove }: { groupId: string; onRemove?: () => void }) => {
  const { t } = useTranslation();
  const { data: groups = [] } = useGroups();
  const group = groups.find((candidate) => candidate.id === groupId);
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted pr-1 pl-3 text-sm font-medium">
      <span className="size-2 rounded-full" style={{ backgroundColor: visibleColor(group?.color) }} />
      {group?.name ?? '…'}
      {onRemove && (
        <button
          type="button"
          className="flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-background"
          aria-label={t('announcements.form.removeGroup', { group: group?.name ?? '' })}
          onClick={onRemove}
        >
          <X className="size-3.5" />
        </button>
      )}
    </span>
  );
};
