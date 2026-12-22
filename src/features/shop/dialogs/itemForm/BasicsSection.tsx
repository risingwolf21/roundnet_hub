import { SegmentedControl } from '@/components/list/ListParts';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FieldHint, FormSection } from '@/features/events/dialogs/EventFormParts';
import { ShopGroup } from '@/repository/ShopRepository';
import { Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ItemSectionProps } from './itemForm';
import { PriceInput } from './PriceInput';

/** Group, name, description and price. Without `groups` the group is fixed. */
export const BasicsSection = ({ form, changeForm, problems, groups }: ItemSectionProps & { groups?: ShopGroup[] }) => {
  const { t } = useTranslation();
  const nameError = problems.includes('name');
  const priceError = problems.includes('price');

  return (
    <FormSection icon={Type} title={t('shop.form.basics')}>
      {groups && groups.length > 1 && (
        <Field className="gap-1.5">
          <FieldLabel>{t('shop.form.group')}</FieldLabel>
          <SegmentedControl
            ariaLabel={t('shop.form.group')}
            value={form.group}
            onChange={(group) => changeForm({ group })}
            options={groups.map((group) => ({ value: group.group, label: group.name }))}
          />
        </Field>
      )}
      <Field className="gap-1.5" data-invalid={nameError}>
        <FieldLabel htmlFor="shop-item-name">{t('shop.form.name')}</FieldLabel>
        <Input
          id="shop-item-name"
          placeholder={t('shop.form.namePlaceholder')}
          maxLength={80}
          aria-invalid={nameError}
          value={form.name}
          onChange={(event) => changeForm({ name: event.target.value })}
        />
        {nameError && <FieldHint error>{t('shop.form.nameRequired')}</FieldHint>}
      </Field>
      <Field className="gap-1.5">
        <FieldLabel htmlFor="shop-item-description">{t('shop.form.description')}</FieldLabel>
        <Textarea
          id="shop-item-description"
          placeholder={t('shop.form.descriptionPlaceholder')}
          maxLength={2000}
          value={form.description}
          onChange={(event) => changeForm({ description: event.target.value })}
        />
      </Field>
      <Field className="gap-1.5" data-invalid={priceError}>
        <FieldLabel htmlFor="shop-item-price">{t('shop.form.price')}</FieldLabel>
        <PriceInput
          id="shop-item-price"
          placeholder="35,00"
          aria-invalid={priceError}
          value={form.price}
          onChange={(price) => changeForm({ price })}
        />
        {priceError && <FieldHint error>{t('shop.form.priceInvalid')}</FieldHint>}
      </Field>
    </FormSection>
  );
};
