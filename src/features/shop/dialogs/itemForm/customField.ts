import type { ShopFieldDraft, ShopItemField } from '@/repository/ShopRepository';
import { formatPrice, MAX_FIELD_LENGTH, parsePrice, parseWholeNumber, splitValues } from '../../shopForm';

/** A custom field of an item while it is edited; numbers and prices as typed. */
export type CustomField = {
  key: string;
  /** Only for fields that are already stored. */
  id?: string;
  label: string;
  kind: ShopItemField['kind'];
  required: boolean;
  maxLength: string;
  min: string;
  max: string;
  options: string;
  /** Surcharge per piece when filled ("3,00"); empty = none. */
  price: string;
};

// Long enough for a name on a jersey.
const NEW_FIELD_LENGTH = '15';
// Codes are mostly initials.
export const NEW_CODE_LENGTH = '2';
// When the length is left empty.
const FALLBACK_LENGTH = 30;
// The limit in the database: 1,000 €.
const MAX_SURCHARGE_CENTS = 100000;

export const createCustomField = (): CustomField => ({
  key: crypto.randomUUID(),
  label: '',
  kind: 'text',
  required: true,
  maxLength: NEW_FIELD_LENGTH,
  min: '',
  max: '',
  options: '',
  price: '',
});

export const toCustomField = (field: ShopItemField): CustomField => ({
  key: field.id,
  id: field.id,
  label: field.label,
  kind: field.kind,
  required: field.required,
  maxLength: field.max_length?.toString() ?? '',
  min: field.min_value?.toString() ?? '',
  max: field.max_value?.toString() ?? '',
  options: field.options.join(', '),
  price: field.price_cents ? formatPrice(field.price_cents) : '',
});

/** The field as it is saved; settings that don't belong to its kind are dropped. */
export const toFieldDraft = (field: CustomField): ShopFieldDraft => {
  const hasLength = field.kind === 'text' || field.kind === 'code';
  const isNumber = field.kind === 'number';
  const length = parseWholeNumber(field.maxLength) ?? FALLBACK_LENGTH;
  return {
    id: field.id,
    label: field.label.trim(),
    kind: field.kind,
    required: field.required,
    max_length: hasLength ? Math.min(Math.max(length, 1), MAX_FIELD_LENGTH) : null,
    min_value: isNumber ? parseWholeNumber(field.min) : null,
    max_value: isNumber ? parseWholeNumber(field.max) : null,
    options: field.kind === 'choice' ? splitValues(field.options) : [],
    price_cents: parsePrice(field.price) ?? 0,
  };
};

/** Same as the message under the field (`shop.form.fieldInvalid`). */
export const isCustomFieldInvalid = (field: CustomField) => {
  const { min_value: min, max_value: max } = toFieldDraft(field);
  const isRangeReversed = min !== null && max !== null && min > max;
  return isLabelMissing(field) || isSurchargeInvalid(field) || areOptionsMissing(field) || isRangeReversed;
};

export const isLabelMissing = (field: CustomField) => !field.label.trim();

export const areOptionsMissing = (field: CustomField) =>
  field.kind === 'choice' && splitValues(field.options).length === 0;

export const isSurchargeInvalid = (field: CustomField) => {
  if (!field.price.trim()) return false;
  const cents = parsePrice(field.price);
  return cents === null || cents > MAX_SURCHARGE_CENTS;
};
