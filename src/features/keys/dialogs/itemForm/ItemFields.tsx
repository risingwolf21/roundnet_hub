import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Field, FieldLabel } from '@/components/ui/field';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { getInitials } from '@/utils';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ITEM_ICONS } from '../../itemIcons';

/** Colours to pick from: distinct at a glance on the list and in event chips. */
export const ITEM_COLORS = ['#16a34a', '#eab308', '#dc2626', '#2563eb', '#7c3aed', '#111111', '#6b7280'];

type IconFieldProps = { icon: string; color: string; onChange: (icon: string) => void };

export const IconField = ({ icon, color, onChange }: IconFieldProps) => {
  const { t } = useTranslation();
  return (
    <Field>
      <FieldLabel>{t('keys.dialog.icon')}</FieldLabel>
      <div role="radiogroup" aria-label={t('keys.dialog.icon')} className="grid grid-cols-6 gap-2 py-1">
        {Object.entries(ITEM_ICONS).map(([name, Icon]) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={name === icon}
            aria-label={t(`keys.icons.${name}`)}
            onClick={() => onChange(name)}
            className={cn(
              'grid h-11 place-items-center rounded-lg border text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              name === icon &&
                'border-2 border-[color:var(--item-color)] bg-[color:var(--item-color)]/10 text-[color:var(--item-color)]'
            )}
            style={{ '--item-color': visibleColor(color) } as React.CSSProperties}
          >
            <Icon className="size-5" />
          </button>
        ))}
      </div>
    </Field>
  );
};

export const ColorField = ({ color, onChange }: { color: string; onChange: (color: string) => void }) => {
  const { t } = useTranslation();
  // A colour set earlier with the old colour field stays selectable.
  const colors = ITEM_COLORS.includes(color) ? ITEM_COLORS : [color, ...ITEM_COLORS];
  return (
    <Field>
      <FieldLabel>{t('common.color')}</FieldLabel>
      <div role="radiogroup" aria-label={t('common.color')} className="flex flex-wrap gap-3 py-1">
        {colors.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={option === color}
            aria-label={option}
            onClick={() => onChange(option)}
            className={cn(
              'size-9 rounded-full outline-none dark:border focus-visible:ring-[3px] focus-visible:ring-ring/50',
              option === color && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
            )}
            style={{ backgroundColor: option }}
          />
        ))}
      </div>
    </Field>
  );
};

export const HolderField = ({ holder, onChange }: { holder: User; onChange: (holder: User) => void }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();

  const pickHolder = async () => {
    const picked = await dialogs.selectSingleUser([holder.id]);
    if (picked) onChange(picked);
  };

  return (
    <Field>
      <FieldLabel htmlFor="item-holder">{t('keys.dialog.holder')}</FieldLabel>
      <button
        id="item-holder"
        type="button"
        onClick={pickHolder}
        className="flex h-11 items-center gap-2 rounded-lg border px-3 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Avatar size="sm" className="size-6">
          <AvatarImage src={holder.avatarUrl || undefined} alt="" />
          <AvatarFallback className="text-[10px]">{getInitials(holder.name ?? '')}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1 truncate">{holder.id === user.id ? t('keys.screen.you') : holder.name}</span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </button>
    </Field>
  );
};
