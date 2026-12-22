import type { ShopGroup, ShopItem, ShopItemDraft, ShopRound } from '@/repository/ShopRepository';
import type { ShopItemFiles } from '@/tanstack/shop';
import { formatPrice, parsePrice, splitValues, unique } from '../../shopForm';
import { CustomField, isCustomFieldInvalid, toCustomField, toFieldDraft } from './customField';

/** What is typed into the item form. Prices and lists of values stay text until the item is saved. */
export type ItemForm = {
  group: string;
  name: string;
  description: string;
  price: string;
  images: FormImage[];
  sizeChartOn: boolean;
  /** A newly picked size chart; the stored one stays while this is unset. */
  sizeChart?: File;
  hasVariants: boolean;
  /** Name and values of the first property, e.g. "Größe" and "S, M, L". */
  axis1: string;
  values1: string;
  hasAxis2: boolean;
  axis2: string;
  values2: string;
  /** Stock per variant, keyed by `variantKey`; kept when values are renamed back. */
  stock: Record<string, number>;
  /** Own prices per value of the first axis (e.g. Longsleeve 42 €), as typed; empty = the item's price. */
  variantPricesOn: boolean;
  variantPrices: Record<string, string>;
  customFields: CustomField[];
};

/** A photo that is already stored, or a newly picked file. */
export type FormImage = { key: string; url: string; stored?: ShopItem['images'][number]; file?: File };

export type ItemSectionProps = {
  form: ItemForm;
  changeForm: (changes: Partial<ItemForm>) => void;
  /** The problems to show; empty until the first try to save. */
  problems: ItemProblem[];
};

export const createItemForm = (item: ShopItem | undefined, group: string): ItemForm => {
  const variants = item?.variants ?? [];
  const joinValues = (values: string[]) => unique(values).filter(Boolean).join(', ');

  // All variants with the same first value have the same price; should they differ, the first one counts.
  const variantPrices: ItemForm['variantPrices'] = {};
  for (const { value1, price_cents: cents } of variants) {
    if (cents !== null) variantPrices[value1] ??= formatPrice(cents);
  }

  return {
    group,
    name: item?.name ?? '',
    description: item?.description ?? '',
    price: item ? formatPrice(item.price_cents) : '',
    images: (item?.images ?? []).map((image) => ({ key: image.id, url: image.url, stored: image })),
    sizeChartOn: !!item?.size_chart_path,
    hasVariants: !!item?.axis1,
    axis1: item?.axis1 ?? '',
    values1: joinValues(variants.map((variant) => variant.value1)),
    hasAxis2: !!item?.axis2,
    axis2: item?.axis2 ?? '',
    values2: joinValues(variants.map((variant) => variant.value2)),
    stock: Object.fromEntries(variants.map(({ value1, value2, stock }) => [variantKey(value1, value2), stock])),
    variantPricesOn: Object.keys(variantPrices).length > 0,
    variantPrices,
    customFields: (item?.fields ?? []).map(toCustomField),
  };
};

/** The group of the form at the start: that of the item or its group order, otherwise the user's first one. */
export const initialGroup = (item: ShopItem | undefined, round: ShopRound | undefined, groups: ShopGroup[]) =>
  item?.group ?? round?.group ?? groups[0]?.group ?? '';

export const variantKey = (value1: string, value2: string) => `${value1}\u0000${value2}`;

/** The values of both axes. An axis that isn't used has the single value ''. */
export const formValues = (form: ItemForm) => ({
  values1: form.hasVariants ? splitValues(form.values1) : [''],
  values2: form.hasVariants && form.hasAxis2 ? splitValues(form.values2) : [''],
});

/** One variant per combination of values; an item without variants has exactly one. */
export const formVariants = (form: ItemForm): ShopItemDraft['variants'] => {
  const { values1, values2 } = formValues(form);
  const ownPricesOn = form.hasVariants && form.variantPricesOn;
  return values1.flatMap((value1) =>
    values2.map((value2) => ({
      value1,
      value2,
      stock: form.stock[variantKey(value1, value2)] ?? 0,
      price_cents: ownPricesOn ? parsePrice(form.variantPrices[value1] ?? '') : null,
    }))
  );
};

/** An own price may be empty, but not something that is no price. */
export const isVariantPriceInvalid = (price: string | undefined) => !!price?.trim() && parsePrice(price) === null;

export type ItemProblem =
  | 'name'
  | 'price'
  | 'axis1'
  | 'values1'
  | 'axis2'
  | 'values2'
  | 'sizeChart'
  | 'customFields'
  | 'variantPrices';

/** Everything that must be fixed before the item can be saved. */
export const findItemProblems = (form: ItemForm, item: ShopItem | undefined): ItemProblem[] => {
  const { values1, values2 } = formValues(form);
  const problems: ItemProblem[] = [];

  if (!form.name.trim()) problems.push('name');
  if (parsePrice(form.price) === null) problems.push('price');
  if (form.sizeChartOn && !form.sizeChart && !item?.size_chart_path) problems.push('sizeChart');
  if (form.customFields.some(isCustomFieldInvalid)) problems.push('customFields');

  if (form.hasVariants) {
    if (!form.axis1.trim()) problems.push('axis1');
    if (values1.length === 0) problems.push('values1');
    const ownPrices = values1.map((value1) => form.variantPrices[value1]);
    if (form.variantPricesOn && ownPrices.some(isVariantPriceInvalid)) problems.push('variantPrices');
  }
  if (form.hasVariants && form.hasAxis2) {
    if (!form.axis2.trim()) problems.push('axis2');
    if (values2.length === 0) problems.push('values2');
  }
  return problems;
};

/** The item as it is saved. Only for a form without problems. */
export const toItemDraft = (form: ItemForm, round: string | null): ShopItemDraft => ({
  group: form.group,
  name: form.name.trim(),
  description: form.description.trim(),
  price_cents: parsePrice(form.price) ?? 0,
  axis1: form.hasVariants ? form.axis1.trim() : null,
  axis2: form.hasVariants && form.hasAxis2 ? form.axis2.trim() : null,
  round,
  variants: formVariants(form),
  fields: form.customFields.map(toFieldDraft),
});

export const toItemFiles = (form: ItemForm, item: ShopItem | undefined): ShopItemFiles => ({
  kept: form.images.flatMap((image) => image.stored ?? []),
  added: form.images.flatMap((image) => image.file ?? []),
  sizeChart: sizeChartChange(form, item),
});

/** undefined = unchanged, null = removed, File = new. */
const sizeChartChange = (form: ItemForm, item: ShopItem | undefined) => {
  if (form.sizeChartOn) return form.sizeChart;
  return item?.size_chart_path ? null : undefined;
};
