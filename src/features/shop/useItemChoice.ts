import { ShopItem } from '@/repository/ShopRepository';
import { useState } from 'react';
import { fieldError, filledFields, unitPrice } from './shopForm';

type Choice = {
  value1: string | null;
  value2: string | null;
  quantity: number;
  /** What is typed into the custom fields, by field id. */
  fields: Record<string, string>;
};

/** What someone picks to order an item: a value per axis (e.g. size and colour), the quantity and the custom fields. */
export const useItemChoice = (item: ShopItem, getInitialChoice: () => Choice) => {
  const [choice, setChoice] = useState(getInitialChoice);
  const { value1, value2, quantity, fields } = choice;
  const change = (changes: Partial<Choice>) => setChoice((current) => ({ ...current, ...changes }));

  const variant = item.variants.find((candidate) => candidate.value1 === value1 && candidate.value2 === value2);
  // Prices are set per value of the first axis, so the price shows as soon as that is chosen.
  const pricedVariant = variant ?? item.variants.find((candidate) => candidate.value1 === value1);
  const fieldErrors = Object.fromEntries(item.fields.map((field) => [field.id, fieldError(field, fields[field.id])]));

  return {
    ...choice,
    change,
    changeField: (id: string, value: string) =>
      setChoice((current) => ({ ...current, fields: { ...current.fields, [id]: value } })),
    variant,
    basePrice: unitPrice(item, pricedVariant, {}),
    totalPrice: unitPrice(item, pricedVariant, fields) * quantity,
    fieldErrors,
    fieldsValid: Object.values(fieldErrors).every((error) => error === null),
    filledFields: filledFields(item.fields, fields),
  };
};
