import { SegmentedControl } from '@/components/list/ListParts';
import { DatePicker } from '@/components/ui/date-picker';
import { Field, FieldLabel } from '@/components/ui/field';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { type Period, type Range, RANGES } from './usePeriod';

const isoDate = (date: Date) => format(date, 'yyyy-MM-dd');

/** Picks a fixed range, or two dates. */
export const PeriodPicker = ({ period }: { period: Period }) => {
  const { t } = useTranslation();
  const { range, from, to, set } = period;

  const changeRange = (value: Range) => {
    // The own dates start with what is shown at the moment.
    if (value === 'custom') set({ range: value, from: isoDate(from), to: isoDate(to) });
    else set({ range: value, from: null, to: null });
  };

  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl<Range>
        ariaLabel={t('admin.analytics.period')}
        value={range}
        onChange={changeRange}
        options={RANGES.map((value) => ({ value, label: t(`admin.analytics.ranges.${value}`) }))}
      />
      {range === 'custom' && (
        <div className="grid grid-cols-2 gap-2">
          <DateField
            id="analytics-from"
            label={t('admin.analytics.from')}
            value={from}
            onChange={(date) => set({ from: isoDate(date) })}
          />
          <DateField
            id="analytics-to"
            label={t('admin.analytics.to')}
            value={to}
            onChange={(date) => set({ to: isoDate(date) })}
          />
        </div>
      )}
    </div>
  );
};

const DateField = ({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: Date;
  onChange: (date: Date) => void;
}) => (
  <Field>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <DatePicker
      id={id}
      value={value}
      onValueChange={(date) => date && onChange(date)}
      dateFormat="PP"
      className="w-full"
    />
  </Field>
);
