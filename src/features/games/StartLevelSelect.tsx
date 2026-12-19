import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTranslation } from 'react-i18next';
import { START_LEVELS, StartLevel } from '@/lib/startLevels';

/** RG division picker with a "no division" option (null). Used at sign-up, in the profile, by admins and for guests. */
export const StartLevelSelect = ({
  id,
  value,
  onChange,
  disabled,
  className = 'w-full',
  describedBy,
}: {
  id: string;
  value: StartLevel | null;
  onChange: (level: StartLevel | null) => void;
  disabled?: boolean;
  className?: string;
  describedBy?: string;
}) => {
  const { t } = useTranslation();
  const items = [
    { label: t('games.startLevel.none'), value: 'none' },
    ...START_LEVELS.map((level) => ({ label: t(`games.startLevel.${level}`), value: level })),
  ];

  return (
    <Select
      items={items}
      value={value ?? 'none'}
      disabled={disabled}
      onValueChange={(next) => {
        const level = !next || next === 'none' ? null : (next as StartLevel);
        if (level !== value) onChange(level);
      }}
    >
      <SelectTrigger id={id} className={className} aria-describedby={describedBy}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
};
