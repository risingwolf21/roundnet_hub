import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { FieldHint, FormSection, ToggleRow } from '@/features/events/dialogs/EventFormParts';
import { Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { splitValues } from '../../shopForm';
import { formValues, isVariantPriceInvalid, ItemForm, ItemSectionProps } from './itemForm';
import { PriceInput } from './PriceInput';

/** Whether the item comes in variants: one or two properties with their values, and own prices per value. */
export const VariantsSection = ({ form, changeForm, problems }: ItemSectionProps) => {
  const { t } = useTranslation();

  // Switching a property on for the first time fills in an example.
  const toggleVariants = (hasVariants: boolean) =>
    changeForm(
      hasVariants && !form.axis1
        ? { hasVariants, axis1: t('shop.form.defaultAxis1'), values1: 'S, M, L, XL' }
        : { hasVariants }
    );
  const toggleAxis2 = (hasAxis2: boolean) =>
    changeForm(
      hasAxis2 && !form.axis2
        ? { hasAxis2, axis2: t('shop.form.defaultAxis2'), values2: t('shop.form.defaultAxis2Values') }
        : { hasAxis2 }
    );

  return (
    <FormSection icon={Layers} title={t('shop.form.variants')}>
      <ToggleRow
        id="shop-item-variants"
        title={t('shop.form.hasVariants')}
        description={t('shop.form.hasVariantsHint')}
        checked={form.hasVariants}
        onCheckedChange={toggleVariants}
      >
        <AxisFields
          nameId="shop-item-axis1"
          valuesId="shop-item-values1"
          name={form.axis1}
          values={form.values1}
          nameError={problems.includes('axis1')}
          valuesError={problems.includes('values1')}
          onNameChange={(axis1) => changeForm({ axis1 })}
          onValuesChange={(values1) =>
            changeForm({ values1, variantPrices: renamePrices(form.variantPrices, form.values1, values1) })
          }
        />
        <FieldHint>{t('shop.form.axisValuesHint')}</FieldHint>
        <ToggleRow
          id="shop-item-axis2"
          title={t('shop.form.hasAxis2')}
          description={t('shop.form.hasAxis2Hint')}
          checked={form.hasAxis2}
          onCheckedChange={toggleAxis2}
        >
          <AxisFields
            nameId="shop-item-axis2-name"
            valuesId="shop-item-values2"
            name={form.axis2}
            values={form.values2}
            nameError={problems.includes('axis2')}
            valuesError={problems.includes('values2')}
            onNameChange={(axis2) => changeForm({ axis2 })}
            onValuesChange={(values2) => changeForm({ values2 })}
          />
        </ToggleRow>
        <VariantPrices form={form} changeForm={changeForm} problems={problems} />
      </ToggleRow>
    </FormSection>
  );
};

/** While a value is being renamed (same count, same position), it keeps its own price. */
const renamePrices = (prices: ItemForm['variantPrices'], oldValues: string, newValues: string) => {
  const before = splitValues(oldValues);
  const after = splitValues(newValues);
  if (before.length !== after.length) return prices;

  const renamed = { ...prices };
  before.forEach((oldValue, index) => {
    const newValue = after[index];
    if (oldValue !== newValue && renamed[oldValue] !== undefined) renamed[newValue] = renamed[oldValue];
  });
  return renamed;
};

/** Name and values of one property, e.g. "Größe" and "S, M, L". */
const AxisFields = ({
  nameId,
  valuesId,
  name,
  values,
  nameError,
  valuesError,
  onNameChange,
  onValuesChange,
}: {
  nameId: string;
  valuesId: string;
  name: string;
  values: string;
  nameError: boolean;
  valuesError: boolean;
  onNameChange: (name: string) => void;
  onValuesChange: (values: string) => void;
}) => {
  const { t } = useTranslation();
  return (
    <>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
        <Field className="gap-1.5" data-invalid={nameError}>
          <FieldLabel htmlFor={nameId}>{t('shop.form.axisName')}</FieldLabel>
          <Input
            id={nameId}
            maxLength={30}
            aria-invalid={nameError}
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
          />
        </Field>
        <Field className="gap-1.5" data-invalid={valuesError}>
          <FieldLabel htmlFor={valuesId}>{t('shop.form.axisValues')}</FieldLabel>
          <Input
            id={valuesId}
            aria-invalid={valuesError}
            value={values}
            onChange={(event) => onValuesChange(event.target.value)}
          />
        </Field>
      </div>
      {(nameError || valuesError) && <FieldHint error>{t('shop.form.axisRequired')}</FieldHint>}
    </>
  );
};

/** An own price for each value of the first property, e.g. a Longsleeve costs more than a Trikot. */
const VariantPrices = ({ form, changeForm, problems }: ItemSectionProps) => {
  const { t } = useTranslation();
  const showProblem = problems.includes('variantPrices');

  return (
    <ToggleRow
      id="shop-item-variant-prices"
      title={t('shop.form.variantPrices', { axis: form.axis1.trim() || t('shop.form.defaultAxis1') })}
      description={t('shop.form.variantPricesHint')}
      checked={form.variantPricesOn}
      onCheckedChange={(variantPricesOn) => changeForm({ variantPricesOn })}
    >
      {formValues(form).values1.map((value, index) => {
        const id = `shop-item-variant-price-${index}`;
        const isInvalid = showProblem && isVariantPriceInvalid(form.variantPrices[value]);
        return (
          <Field
            key={value}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2"
            data-invalid={isInvalid}
          >
            <FieldLabel htmlFor={id} className="truncate">
              {value}
            </FieldLabel>
            <PriceInput
              id={id}
              placeholder={form.price || '0,00'}
              aria-invalid={isInvalid}
              value={form.variantPrices[value] ?? ''}
              onChange={(price) => changeForm({ variantPrices: { ...form.variantPrices, [value]: price } })}
            />
          </Field>
        );
      })}
      {showProblem && <FieldHint error>{t('shop.form.priceInvalid')}</FieldHint>}
    </ToggleRow>
  );
};
