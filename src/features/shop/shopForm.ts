// The shop's rules: prices, custom fields and where a group order stands. The database applies the same ones.

/** The highest price the database accepts, in euros. */
const MAX_PRICE_EUROS = 100000;

/** Text and code fields without their own limit, and the most a field can allow. */
export const MAX_FIELD_LENGTH = 100;

/** "S, M, L" → ['S', 'M', 'L'], trimmed and without duplicates or blanks. */
export const splitValues = (text: string) => {
  const values = text.split(',').map((value) => value.trim());
  return unique(values.filter(Boolean));
};

export const unique = (values: string[]) => [...new Set(values)];

/** "35" / "35,5" / "35.50" → 3550 cents; null when it is no price. */
export const parsePrice = (text: string): number | null => {
  if (text.trim() === '') return null;
  const euros = Number(text.trim().replace(',', '.'));
  const isPrice = Number.isFinite(euros) && euros >= 0 && euros <= MAX_PRICE_EUROS;
  return isPrice ? Math.round(euros * 100) : null;
};

/** 4200 → "42,00", as typed into a price field. */
export const formatPrice = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** Where a round stands: draft (not opened), open (taking orders), closed (deadline passed), arrived (goods are in). */
export type RoundState = 'draft' | 'open' | 'closed' | 'arrived';

export const roundState = (
  round: { opened_at: string | null; closed_at: string | null; arrived_at: string | null; closes_at: string },
  now = Date.now()
): RoundState => {
  if (round.arrived_at) return 'arrived';
  if (!round.opened_at) return 'draft';
  const deadlinePassed = new Date(round.closes_at).getTime() <= now;
  return round.closed_at || deadlinePassed ? 'closed' : 'open';
};

export type FieldRule = {
  kind: 'text' | 'number' | 'choice' | 'code';
  required: boolean;
  max_length: number | null;
  min_value: number | null;
  max_value: number | null;
  options: string[];
};

export type FieldError = 'required' | 'tooLong' | 'number' | 'range' | 'choice' | 'code';

/** The same rules as shop_line_fields(); null when the value is fine. */
export const fieldError = (field: FieldRule, typedValue: string | undefined): FieldError | null => {
  const value = (typedValue ?? '').trim();
  if (!value) return field.required ? 'required' : null;

  const isTooLong = value.length > (field.max_length ?? MAX_FIELD_LENGTH);
  switch (field.kind) {
    case 'text':
      return isTooLong ? 'tooLong' : null;
    case 'code':
      if (!/^[A-Z0-9]+$/.test(value.toUpperCase())) return 'code';
      return isTooLong ? 'tooLong' : null;
    case 'choice':
      return field.options.includes(value) ? null : 'choice';
    case 'number': {
      const number = parseWholeNumber(value);
      if (number === null) return 'number';
      const isTooSmall = field.min_value !== null && number < field.min_value;
      const isTooLarge = field.max_value !== null && number > field.max_value;
      return isTooSmall || isTooLarge ? 'range' : null;
    }
  }
};

/** Null when it is no whole number, or has more than 9 digits (more don't fit the database column). */
export const parseWholeNumber = (text: string) => (/^-?\d{1,9}$/.test(text.trim()) ? Number(text.trim()) : null);

/** The filled fields of a piece, trimmed, by field id. */
export const filledFields = (fields: { id: string }[], values: Record<string, string>): Record<string, string> =>
  Object.fromEntries(fields.map(({ id }) => [id, (values[id] ?? '').trim()]).filter(([, value]) => value !== ''));

type PricedItem = { price_cents: number; fields: { id: string; price_cents: number }[] };

/** Price of one piece: the variant's price (or the item's) plus the surcharge of every filled field, as in the order RPCs. */
export const unitPrice = (
  item: PricedItem,
  variant: { price_cents: number | null } | undefined,
  values: Record<string, string> | undefined
) => {
  const surcharges = item.fields.filter((field) => values?.[field.id]?.trim()).map((field) => field.price_cents);
  return (variant?.price_cents ?? item.price_cents) + surcharges.reduce((sum, cents) => sum + cents, 0);
};

/**
 * The first-axis value chosen when an item opens: the only one, or the one at the item's own price when
 * other values cost extra (e.g. Trikot next to Longsleeve and Tank Top); otherwise none.
 */
export const defaultValue1 = (variants: { value1: string; price_cents: number | null }[]): string | null => {
  const values = unique(variants.map((variant) => variant.value1));
  if (values.length === 1) return values[0];
  if (!variants.some((variant) => variant.price_cents !== null)) return null;
  return variants.find((variant) => variant.price_cents === null)?.value1 ?? null;
};
