/** "S, M, L" → ['S', 'M', 'L'], trimmed and without duplicates or blanks. */
export const splitValues = (text: string) => [...new Set(text.split(',').map((x) => x.trim()).filter(Boolean))];

/** "35" / "35,5" / "35.50" → 3550 cents; null when it is no price. */
export const parsePrice = (text: string): number | null => {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 100000 ? Math.round(value * 100) : null;
};
