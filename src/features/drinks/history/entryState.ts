import type { HistoryWithPayment } from '@/repository/DrinkRepository';

/** A voucher costs nothing, whatever its payment says; null: no payment belongs to the entry. */
export type EntryState = 'voucher' | 'open' | 'paid' | null;

export const entryState = (entry: HistoryWithPayment): EntryState => {
  if (entry.voucher) return 'voucher';
  if (entry.payments?.paymentState === 'Open') return 'open';
  if (entry.payments?.paymentState === 'Fulfilled') return 'paid';
  return null;
};
