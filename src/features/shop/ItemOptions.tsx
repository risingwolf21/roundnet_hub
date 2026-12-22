import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { FieldHint, Stepper } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { ShopItemField } from '@/repository/ShopRepository';
import { useTranslation } from 'react-i18next';
import { FieldError, MAX_FIELD_LENGTH } from './shopForm';
import { useMoney } from './ShopParts';

// A minus sign and the 9 digits `parseWholeNumber` accepts.
const MAX_NUMBER_LENGTH = 10;

const MAX_QUANTITY = 99;

/** Options of one variant axis (or choice field); options without stock (for the other choice) are struck through. */
export const AxisOptions = ({
  label,
  options,
  value,
  isOut,
  onChange,
}: {
  label: string;
  options: string[];
  value: string | null;
  isOut?: (option: string) => boolean;
  onChange: (value: string) => void;
}) => (
  <div className="flex flex-col gap-2">
    <p className="text-sm font-medium">{label}</p>
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const out = isOut?.(option) ?? false;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            disabled={out}
            onClick={() => onChange(option)}
            className={cn(
              'h-10 min-w-12 rounded-lg border px-3 text-sm font-medium',
              value === option ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
              out && 'text-muted-foreground line-through opacity-60'
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  </div>
);

type FieldInputProps = {
  field: ShopItemField;
  value: string;
  error: FieldError | null;
  onChange: (value: string) => void;
};

/** Input for one custom field of an item; shows "(optional)" and the surcharge in the label. */
export const FieldInput = (props: FieldInputProps) => {
  const { t } = useTranslation();
  const money = useMoney();
  const { field } = props;
  const label = [
    field.label,
    !field.required && t('shop.round.optional'),
    field.price_cents > 0 && t('shop.round.surcharge', { price: money(field.price_cents) }),
  ]
    .filter(Boolean)
    .join(' ');

  return field.kind === 'choice' ? <ChoiceInput {...props} label={label} /> : <TypedInput {...props} label={label} />;
};

const ChoiceInput = ({ field, label, value, error, onChange }: FieldInputProps & { label: string }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <AxisOptions label={label} options={field.options} value={value || null} onChange={onChange} />
      {error && <FieldHint error>{t(`shop.round.fieldError.${error}`)}</FieldHint>}
    </div>
  );
};

/** Text, number or code. */
const TypedInput = ({ field, label, value, error, onChange }: FieldInputProps & { label: string }) => {
  const { t } = useTranslation();
  const id = `shop-field-${field.id}`;
  const isNumber = field.kind === 'number';
  const isCode = field.kind === 'code';
  const maxLength = field.max_length ?? MAX_FIELD_LENGTH;

  const getHint = () => {
    if (isCode) return t('shop.round.codeHint', { count: maxLength });
    const hasRange = field.min_value !== null || field.max_value !== null;
    if (isNumber && hasRange) {
      return t('shop.round.fieldRange', { min: field.min_value ?? '…', max: field.max_value ?? '…' });
    }
    return null;
  };
  const hint = getHint();

  return (
    <Field className="gap-1.5" data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        inputMode={isNumber ? 'numeric' : undefined}
        autoCapitalize={isCode ? 'characters' : undefined}
        maxLength={isNumber ? MAX_NUMBER_LENGTH : maxLength}
        aria-invalid={!!error}
        value={value}
        onChange={(event) => onChange(isCode ? event.target.value.toUpperCase() : event.target.value)}
      />
      {error && <FieldHint error>{t(`shop.round.fieldError.${error}`, { max: maxLength })}</FieldHint>}
      {hint && <FieldHint>{hint}</FieldHint>}
    </Field>
  );
};

/** How many pieces to order. */
export const QuantityField = ({ value, onChange }: { value: number; onChange: (value: number) => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm font-medium">{t('shop.item.quantity')}</p>
      <Stepper
        label={t('shop.item.quantity')}
        min={1}
        value={value}
        onChange={(quantity) => onChange(Math.min(Math.max(1, quantity), MAX_QUANTITY))}
      />
    </div>
  );
};
