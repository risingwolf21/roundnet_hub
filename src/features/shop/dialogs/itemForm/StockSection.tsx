import { Input } from '@/components/ui/input';
import { FieldHint, FormSection, Stepper } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { Boxes } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formValues, formVariants, ItemForm, ItemSectionProps, variantKey } from './itemForm';

// The limit in the database.
const MAX_STOCK = 100000;

type ChangeStock = (value1: string, value2: string, stock: number) => void;

/** How many pieces are left: one number, or one per variant. */
export const StockSection = ({ form, changeForm }: Omit<ItemSectionProps, 'problems'>) => {
  const { t } = useTranslation();
  const variants = formVariants(form);
  const total = variants.reduce((sum, variant) => sum + variant.stock, 0);

  const changeStock: ChangeStock = (value1, value2, stock) => {
    const allowedStock = Math.min(Math.max(0, stock), MAX_STOCK);
    changeForm({ stock: { ...form.stock, [variantKey(value1, value2)]: allowedStock } });
  };

  return (
    <FormSection icon={Boxes} title={t('shop.form.stock', { count: total })}>
      {!form.hasVariants && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium">{t('shop.form.pieces')}</span>
          <Stepper label={t('shop.form.pieces')} value={total} onChange={(stock) => changeStock('', '', stock)} />
        </div>
      )}
      {form.hasVariants && variants.length === 0 && <FieldHint>{t('shop.form.stockNeedsValues')}</FieldHint>}
      {form.hasVariants && variants.length > 0 && <StockTable form={form} changeStock={changeStock} />}
      <FieldHint>{t('shop.form.stockHint')}</FieldHint>
    </FormSection>
  );
};

/** One row per value of the first property, one column per value of the second (if there is one). */
const StockTable = ({ form, changeStock }: { form: ItemForm; changeStock: ChangeStock }) => {
  const { values1, values2 } = formValues(form);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-sm">
        {form.hasAxis2 && (
          <thead>
            <tr>
              <th />
              {values2.map((value2) => (
                <th key={value2} scope="col" className="px-1 text-xs font-medium text-muted-foreground">
                  {value2}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {values1.map((value1) => (
            <tr key={value1}>
              <th scope="row" className="pr-2 text-left font-medium">
                {value1}
              </th>
              {values2.map((value2) => (
                <td key={value2}>
                  <StockInput
                    variantLabel={[value1, value2].filter(Boolean).join(' · ')}
                    stock={form.stock[variantKey(value1, value2)] ?? 0}
                    onChange={(stock) => changeStock(value1, value2, stock)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const StockInput = ({
  variantLabel,
  stock,
  onChange,
}: {
  variantLabel: string;
  stock: number;
  onChange: (stock: number) => void;
}) => {
  const { t } = useTranslation();
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={0}
      aria-label={t('shop.form.stockFor', { variant: variantLabel })}
      className={cn('h-10 min-w-16 text-center', stock === 0 && 'border-destructive/60 bg-destructive/5')}
      value={stock}
      onChange={(event) => onChange(Number.parseInt(event.target.value) || 0)}
    />
  );
};
