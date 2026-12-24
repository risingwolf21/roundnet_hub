import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

/** The spezi points of both teams as typed ('' = nothing yet), and whether they were worth a set. */
export type SpeziPoints = { a: string; b: string; setAwarded: boolean };

/** A switch for spezi points and, while it is on, their inputs. */
export const SpeziFields = ({
  idPrefix,
  labelA,
  labelB,
  enabled,
  onEnabledChange,
  points,
  onPointsChange,
  rowClassName,
}: {
  idPrefix: string;
  labelA: string;
  labelB: string;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  points: SpeziPoints;
  onPointsChange: (changes: Partial<SpeziPoints>) => void;
  rowClassName?: string;
}) => {
  const { t } = useTranslation();
  return (
    <>
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${idPrefix}-enabled`}
          checked={enabled}
          onCheckedChange={(checked) => onEnabledChange(!!checked)}
        />
        <label htmlFor={`${idPrefix}-enabled`} className="text-sm font-medium cursor-pointer">
          {t('matches.spezi.enable')}
        </label>
      </div>
      {enabled && (
        <>
          <div className={cn('flex', rowClassName)}>
            <PointsInput label={labelA} points={points.a} onChange={(a) => onPointsChange({ a })} />
            <PointsInput label={labelB} points={points.b} onChange={(b) => onPointsChange({ b })} />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${idPrefix}-awarded`}
              checked={points.setAwarded}
              onCheckedChange={(checked) => onPointsChange({ setAwarded: !!checked })}
            />
            <label htmlFor={`${idPrefix}-awarded`} className="text-sm cursor-pointer">
              {t('matches.spezi.setAwarded')}
            </label>
          </div>
        </>
      )}
    </>
  );
};

const PointsInput = ({
  label,
  points,
  onChange,
}: {
  label: string;
  points: string;
  onChange: (points: string) => void;
}) => (
  <div className="flex-1 flex flex-col gap-1">
    <span className="text-xs text-muted-foreground">{label}</span>
    <Input type="number" min={0} value={points} onChange={(event) => onChange(event.target.value)} placeholder="0" />
  </div>
);
