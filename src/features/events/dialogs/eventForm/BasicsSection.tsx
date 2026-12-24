import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { GroupWithUserRole } from '@/types/supabaseTypes';
import { ChevronRight, TriangleAlert, Type, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldHint, FormSection } from '../EventFormParts';
import { EventSectionProps } from './eventDraft';
import { EventProblem } from './eventProblems';

type BasicsSectionProps = EventSectionProps & {
  eventGroup?: Group | null;
  /** The problems to show; empty until the first try to save. */
  problems: EventProblem[];
};

/** Title, description and group. */
export const BasicsSection = ({ event, changeEvent, eventGroup, problems }: BasicsSectionProps) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const titleError = problems.includes('titleTooShort');
  const descriptionError = problems.includes('descriptionEmpty');

  // Only members of its group see an event, so warn before it "disappears" for the person who creates it.
  const isMemberOfGroup = (user.groups as GroupWithUserRole[]).some(
    (group) => group.id === event.group && (group.user_role === 'user' || group.user_role === 'admin')
  );

  return (
    <FormSection icon={Type} title={t('events.creation.sectionBasics')}>
      <Field className="gap-1.5" data-invalid={titleError}>
        <FieldLabel htmlFor="event-title">{t('events.creation.titleLabel')}</FieldLabel>
        <Input
          id="event-title"
          name="event-title"
          placeholder={t('events.creation.titlePlaceholder')}
          className="w-full"
          aria-invalid={titleError}
          value={event.title}
          onChange={(event) => changeEvent({ title: event.target.value })}
          required
        />
        <FieldHint error={titleError}>{t('events.creation.titleHint')}</FieldHint>
      </Field>

      <Field className="gap-1.5" data-invalid={descriptionError}>
        <FieldLabel htmlFor="event-description">{t('events.creation.descriptionLabel')}</FieldLabel>
        <Textarea
          id="event-description"
          name="event-description"
          placeholder={t('events.creation.descriptionPlaceholder')}
          className="min-h-24 w-full"
          aria-invalid={descriptionError}
          value={event.description}
          onChange={(event) => changeEvent({ description: event.target.value })}
          required
        />
      </Field>

      <GroupField
        initialGroup={eventGroup ?? null}
        hasError={problems.includes('noGroupSelected')}
        onSelect={(group) => changeEvent({ group: group.id })}
      />

      {event.group && !isMemberOfGroup && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertTitle>{t('events.creation.notMemberOfGroupTitle')}</AlertTitle>
          <AlertDescription>{t('events.creation.notMemberOfGroup')}</AlertDescription>
        </Alert>
      )}
    </FormSection>
  );
};

type GroupFieldProps = {
  initialGroup: Group | null;
  hasError: boolean;
  onSelect: (group: Group) => void;
};

const GroupField = ({ initialGroup, hasError, onSelect }: GroupFieldProps) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const [selectedGroup, setSelectedGroup] = useState(initialGroup);

  const pickGroup = async () => {
    const group = await dialogs.selectGroup([], selectedGroup?.id, { fullMemberOnly: true });
    if (!group) return;
    setSelectedGroup(group);
    onSelect(group);
  };

  return (
    <Field className="gap-1.5">
      <FieldLabel>{t('events.creation.groupLabel')}</FieldLabel>
      <button
        type="button"
        className={cn(
          'flex items-center gap-3 rounded-lg border bg-background px-3 py-2.5 text-left',
          hasError && 'border-destructive'
        )}
        onClick={pickGroup}
      >
        <Users className="size-4 text-muted-foreground" />
        <span className={cn('flex-1 truncate text-sm', !selectedGroup && 'text-muted-foreground')}>
          {selectedGroup?.name ?? t('events.creation.noGroupChosen')}
        </span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </button>
      {hasError && <FieldHint error>{t('events.creation.noGroupSelected')}</FieldHint>}
    </Field>
  );
};
