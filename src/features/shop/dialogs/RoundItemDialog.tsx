import { buttonVariants, Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { DialogProps } from '@/contexts/DialogsProvider';
import { FieldHint, Stepper } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { ShopCartLine, shopFileUrl, ShopItem, ShopItemField } from '@/repository/ShopRepository';
import { FileText, ShoppingCart } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AxisOptions, ItemPhoto, useMoney } from '../ShopParts';
import { fieldError } from '../shopForm';

const FORM_ID = 'shop-round-item-form';

const unique = (values: string[]) => [...new Set(values)];

const FieldInput = ({ field, value, error, onChange }: { field: ShopItemField; value: string; error: string | null; onChange: (value: string) => void }) => {
  const { t } = useTranslation();
  const label = field.required ? field.label : `${field.label} ${t('shop.round.optional')}`;
  const hint =
    field.kind === 'number' && (field.min_value !== null || field.max_value !== null)
      ? t('shop.round.fieldRange', { min: field.min_value ?? '…', max: field.max_value ?? '…' })
      : null;
  if (field.kind === 'choice') {
    return (
      <div className="flex flex-col gap-1.5">
        <AxisOptions label={label} options={field.options} value={value || null} onChange={onChange} />
        {error && <FieldHint error>{t(`shop.round.fieldError.${error}`)}</FieldHint>}
      </div>
    );
  }
  const id = `shop-field-${field.id}`;
  return (
    <Field className="gap-1.5" data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        inputMode={field.kind === 'number' ? 'numeric' : undefined}
        maxLength={field.kind === 'text' ? (field.max_length ?? 100) : 10}
        aria-invalid={!!error}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <FieldHint error>{t(`shop.round.fieldError.${error}`, { max: field.max_length ?? 100 })}</FieldHint>}
      {hint && <FieldHint>{hint}</FieldHint>}
    </Field>
  );
};

type Payload = { item: ShopItem; line?: ShopCartLine };

/** Picks variant, quantity and the item's custom fields for one cart entry of a round. */
export const RoundItemDialog = ({ payload: { item, line }, open, onClose }: DialogProps<Payload, ShopCartLine>) => {
  const { t } = useTranslation();
  const money = useMoney();
  const current = item.variants.find((v) => v.id === line?.variant);
  const values1 = unique(item.variants.map((v) => v.value1));
  const values2 = unique(item.variants.map((v) => v.value2));
  const [value1, setValue1] = useState<string | null>(current?.value1 ?? (values1.length === 1 ? values1[0] : null));
  const [value2, setValue2] = useState<string | null>(current?.value2 ?? (values2.length === 1 ? values2[0] : null));
  const [quantity, setQuantity] = useState(line?.quantity ?? 1);
  const [fields, setFields] = useState<Record<string, string>>(line?.fields ?? {});
  const [submitted, setSubmitted] = useState(false);

  const variant = item.variants.find((v) => v.value1 === value1 && v.value2 === value2);
  const errors = Object.fromEntries(item.fields.map((f) => [f.id, fieldError(f, fields[f.id])]));
  const valid = !!variant && Object.values(errors).every((e) => e === null);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    if (!valid || !variant) return;
    const values = Object.fromEntries(item.fields.flatMap((f) => (fields[f.id]?.trim() ? [[f.id, fields[f.id].trim()]] : [])));
    onClose({ variant: variant.id, quantity, fields: values });
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-[min(92dvh,48rem)] md:w-[min(calc(100%-3rem),32rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1 truncate">{item.name}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="p-0">
          <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 p-3 pb-6">
            <div className="flex items-start gap-3">
              <ItemPhoto item={item} className="size-20 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{money(item.price_cents)}</p>
                {item.description && <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{item.description}</p>}
              </div>
            </div>
            {item.size_chart_path && (
              <a href={shopFileUrl(item.size_chart_path)} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: 'outline' }), 'h-10 self-start px-3')}>
                <FileText />
                {t('shop.item.sizeChart')}
              </a>
            )}
            {item.axis1 && values1.length > 1 && <AxisOptions label={item.axis1} options={values1} value={value1} onChange={setValue1} />}
            {item.axis2 && values2.length > 1 && <AxisOptions label={item.axis2} options={values2} value={value2} onChange={setValue2} />}
            {submitted && !variant && <FieldHint error>{t('shop.round.chooseVariant')}</FieldHint>}
            {item.fields.map((field) => (
              <FieldInput
                key={field.id}
                field={field}
                value={fields[field.id] ?? ''}
                error={submitted ? errors[field.id] : null}
                onChange={(value) => setFields((prev) => ({ ...prev, [field.id]: value }))}
              />
            ))}
            {item.fields.length > 0 && <FieldHint>{t('shop.round.fieldsPerPiece')}</FieldHint>}
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{t('shop.item.quantity')}</p>
              <Stepper label={t('shop.item.quantity')} min={1} value={quantity} onChange={(value) => setQuantity(Math.min(Math.max(1, value), 99))} />
            </div>
          </form>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button type="submit" form={FORM_ID} size="lg" className="w-full">
            <ShoppingCart />
            {line ? t('shop.round.updateLine', { total: money(item.price_cents * quantity) }) : t('shop.round.addToCart', { total: money(item.price_cents * quantity) })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
