import { cn } from '@/lib/utils';
import { EyeOff, Lock, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const OPTIONS = [
  { value: 'open', icon: UserPlus },
  { value: 'request', icon: Lock },
  { value: 'hidden', icon: EyeOff },
] as const;

/** Who sees and joins the group. `parentName` is set for a subgroup, which only its main group's members can see. */
export const GroupAccessPicker = ({
  value,
  onChange,
  parentName,
}: {
  value: Group['access'];
  onChange: (value: Group['access']) => void;
  parentName?: string;
}) => {
  const { t } = useTranslation();

  return (
    <div role="radiogroup" aria-label={t('groups.access.title')} className="flex flex-col gap-2">
      {OPTIONS.map(({ value: option, icon: Icon }) => {
        const selected = value === option;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option)}
            className={cn(
              'flex items-start gap-3 rounded-lg border p-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              selected && 'border-primary bg-primary/5 ring-1 ring-primary'
            )}
          >
            <Icon className={cn('mt-0.5 size-4 shrink-0', selected ? 'text-primary' : 'text-muted-foreground')} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{t(`groups.access.${option}.title`)}</span>
              <span className="block text-xs text-muted-foreground">
                {parentName && option !== 'hidden'
                  ? t(`groups.access.${option}.hintSubgroup`, { group: parentName })
                  : t(`groups.access.${option}.hint`)}
              </span>
            </span>
            <span
              aria-hidden
              className={cn('mt-0.5 size-4 shrink-0 rounded-full border-2', selected && 'border-[5px] border-primary')}
            />
          </button>
        );
      })}
      {parentName && <p className="text-xs text-muted-foreground">{t('groups.access.eventsHint')}</p>}
    </div>
  );
};
