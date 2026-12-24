import { FormSection } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { CalendarCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FeedScope } from './feedEvents';

/** The choice between the two feeds, each with what makes an event appear or disappear. */
export const ScopeCard = ({ scope, onChange }: { scope: FeedScope; onChange: (scope: FeedScope) => void }) => {
  const { t } = useTranslation();
  return (
    <FormSection icon={CalendarCheck} title={t('profile.calendar.scopeLabel')}>
      <div role="radiogroup" aria-label={t('profile.calendar.scopeLabel')} className="flex flex-col gap-2">
        <ScopeOption
          label={t('profile.calendar.scopeAttending')}
          hint={t('profile.calendar.scopeAttendingHint')}
          selected={scope === 'attending'}
          onSelect={() => onChange('attending')}
        />
        <ScopeOption
          label={t('profile.calendar.scopeAll')}
          hint={t('profile.calendar.scopeAllHint')}
          selected={scope === 'all'}
          onSelect={() => onChange('all')}
        />
      </div>
    </FormSection>
  );
};

type ScopeOptionProps = { label: string; hint: string; selected: boolean; onSelect: () => void };

const ScopeOption = ({ label, hint, selected, onSelect }: ScopeOptionProps) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    onClick={onSelect}
    className={cn(
      'flex gap-3 rounded-lg border p-3 text-left transition-colors',
      selected ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
    )}
  >
    <span
      className={cn(
        'mt-0.5 size-4 shrink-0 rounded-full bg-background',
        selected ? 'border-5 border-primary' : 'border-2 border-muted-foreground/50'
      )}
    />
    <span className="flex min-w-0 flex-col">
      <span className="text-sm font-medium">{label}</span>
      <span className="text-xs text-muted-foreground">{hint}</span>
    </span>
  </button>
);
