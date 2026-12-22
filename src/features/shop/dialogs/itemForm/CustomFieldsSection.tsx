import { SegmentedControl } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { FieldHint, FormSection, ToggleRow } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { ListChecks, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MAX_FIELD_LENGTH } from '../../shopForm';
import {
  areOptionsMissing,
  createCustomField,
  CustomField,
  isCustomFieldInvalid,
  isLabelMissing,
  isSurchargeInvalid,
  NEW_CODE_LENGTH,
} from './customField';
import { ItemSectionProps } from './itemForm';
import { PriceInput } from './PriceInput';

const KINDS = ['text', 'number', 'choice', 'code'] as const;

/** What members fill in per piece, e.g. the name and number on a jersey. */
export const CustomFieldsSection = ({
  form,
  changeForm,
  problems,
  isRoundItem,
}: ItemSectionProps & { isRoundItem: boolean }) => {
  const { t } = useTranslation();
  const { customFields } = form;

  const changeField = (key: string, changes: Partial<CustomField>) =>
    changeForm({ customFields: customFields.map((field) => (field.key === key ? { ...field, ...changes } : field)) });
  const removeField = (key: string) => changeForm({ customFields: customFields.filter((field) => field.key !== key) });
  const addField = () => changeForm({ customFields: [...customFields, createCustomField()] });

  return (
    <FormSection icon={ListChecks} title={t('shop.form.fields')}>
      <FieldHint>{isRoundItem ? t('shop.form.fieldsHint') : t('shop.form.fieldsHintStock')}</FieldHint>
      {customFields.map((field, index) => (
        <FieldEditor
          key={field.key}
          field={field}
          index={index}
          showProblems={problems.includes('customFields')}
          onChange={(changes) => changeField(field.key, changes)}
          onRemove={() => removeField(field.key)}
        />
      ))}
      <Button type="button" variant="outline" className="self-start" onClick={addField}>
        <Plus />
        {t('shop.form.addField')}
      </Button>
    </FormSection>
  );
};

type FieldEditorProps = {
  field: CustomField;
  index: number;
  showProblems: boolean;
  onChange: (changes: Partial<CustomField>) => void;
  onRemove: () => void;
};

const FieldEditor = ({ field, index, showProblems, onChange, onRemove }: FieldEditorProps) => {
  const { t } = useTranslation();
  const id = `shop-field-${index}`;
  const isInvalid = showProblems && isCustomFieldInvalid(field);

  return (
    <div className={cn('flex flex-col gap-3 rounded-lg border bg-background p-3', isInvalid && 'border-destructive')}>
      <div className="flex items-end gap-2">
        <Field className="flex-1 gap-1.5" data-invalid={showProblems && isLabelMissing(field)}>
          <FieldLabel htmlFor={`${id}-label`}>{t('shop.form.fieldLabel')}</FieldLabel>
          <Input
            id={`${id}-label`}
            maxLength={40}
            placeholder={t('shop.form.fieldLabelPlaceholder')}
            value={field.label}
            onChange={(event) => onChange({ label: event.target.value })}
          />
        </Field>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('shop.form.removeField', { index: index + 1 })}
          onClick={onRemove}
        >
          <Trash2 />
        </Button>
      </div>
      <SegmentedControl
        ariaLabel={t('shop.form.fieldKind')}
        value={field.kind}
        onChange={(kind) => onChange(kind === 'code' ? { kind, maxLength: NEW_CODE_LENGTH } : { kind })}
        options={KINDS.map((kind) => ({ value: kind, label: t(`shop.form.fieldKinds.${kind}`) }))}
      />
      <KindSettings id={id} field={field} showProblems={showProblems} onChange={onChange} />
      <Field className="gap-1.5" data-invalid={showProblems && isSurchargeInvalid(field)}>
        <FieldLabel htmlFor={`${id}-price`}>{t('shop.form.fieldPrice')}</FieldLabel>
        <PriceInput
          id={`${id}-price`}
          placeholder="0,00"
          value={field.price}
          onChange={(price) => onChange({ price })}
        />
        <FieldHint>{t('shop.form.fieldPriceHint')}</FieldHint>
      </Field>
      <ToggleRow
        id={`${id}-required`}
        title={t('shop.form.fieldRequired')}
        checked={field.required}
        onCheckedChange={(required) => onChange({ required })}
      />
      {isInvalid && <FieldHint error>{t('shop.form.fieldInvalid')}</FieldHint>}
    </div>
  );
};

/** The settings only this kind of field has: the length of a text, the range of a number, the options of a choice. */
const KindSettings = ({
  id,
  field,
  showProblems,
  onChange,
}: Pick<FieldEditorProps, 'field' | 'showProblems' | 'onChange'> & { id: string }) => {
  const { t } = useTranslation();

  switch (field.kind) {
    case 'text':
    case 'code':
      return (
        <Field className="gap-1.5">
          <FieldLabel htmlFor={`${id}-max-length`}>{t('shop.form.fieldMaxLength')}</FieldLabel>
          <Input
            id={`${id}-max-length`}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_FIELD_LENGTH}
            value={field.maxLength}
            onChange={(event) => onChange({ maxLength: event.target.value })}
          />
        </Field>
      );
    case 'number':
      return (
        <div className="grid grid-cols-2 gap-2">
          <Field className="gap-1.5">
            <FieldLabel htmlFor={`${id}-min`}>{t('shop.form.fieldMin')}</FieldLabel>
            <Input
              id={`${id}-min`}
              inputMode="numeric"
              value={field.min}
              onChange={(event) => onChange({ min: event.target.value })}
            />
          </Field>
          <Field className="gap-1.5">
            <FieldLabel htmlFor={`${id}-max`}>{t('shop.form.fieldMax')}</FieldLabel>
            <Input
              id={`${id}-max`}
              inputMode="numeric"
              value={field.max}
              onChange={(event) => onChange({ max: event.target.value })}
            />
          </Field>
        </div>
      );
    case 'choice':
      return (
        <Field className="gap-1.5" data-invalid={showProblems && areOptionsMissing(field)}>
          <FieldLabel htmlFor={`${id}-options`}>{t('shop.form.fieldOptions')}</FieldLabel>
          <Input
            id={`${id}-options`}
            placeholder={t('shop.form.fieldOptionsPlaceholder')}
            value={field.options}
            onChange={(event) => onChange({ options: event.target.value })}
          />
        </Field>
      );
  }
};
