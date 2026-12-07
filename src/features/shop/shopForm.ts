/** "S, M, L" → ['S', 'M', 'L'], trimmed and without duplicates or blanks. */
export const splitValues = (text: string) => [...new Set(text.split(',').map((x) => x.trim()).filter(Boolean))];

/** "35" / "35,5" / "35.50" → 3550 cents; null when it is no price. */
export const parsePrice = (text: string): number | null => {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 100000 ? Math.round(value * 100) : null;
};

/** Where a round stands: draft (not opened), open (taking orders), closed (deadline passed), arrived (goods are in). */
export type RoundState = 'draft' | 'open' | 'closed' | 'arrived';

export const roundState = (
  round: { opened_at: string | null; closed_at: string | null; arrived_at: string | null; closes_at: string },
  now = Date.now()
): RoundState =>
  round.arrived_at ? 'arrived' : !round.opened_at ? 'draft' : round.closed_at || new Date(round.closes_at).getTime() <= now ? 'closed' : 'open';

export type FieldRule = {
  kind: 'text' | 'number' | 'choice';
  required: boolean;
  max_length: number | null;
  min_value: number | null;
  max_value: number | null;
  options: string[];
};

/** The same rules as shop_submit_round_order(); null when the value is fine. */
export const fieldError = (field: FieldRule, raw: string | undefined): 'required' | 'tooLong' | 'number' | 'range' | 'choice' | null => {
  const value = (raw ?? '').trim();
  if (!value) return field.required ? 'required' : null;
  if (field.kind === 'text') return value.length > (field.max_length ?? 100) ? 'tooLong' : null;
  if (field.kind === 'choice') return field.options.includes(value) ? null : 'choice';
  if (!/^-?\d{1,9}$/.test(value)) return 'number';
  const n = Number(value);
  return (field.min_value !== null && n < field.min_value) || (field.max_value !== null && n > field.max_value) ? 'range' : null;
};
