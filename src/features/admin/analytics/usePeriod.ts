import { endOfDay, parseISO, startOfDay, subDays, subMonths } from 'date-fns';
import { useSearchParams } from 'react-router';

export const RANGES = ['30d', '3m', '12m', 'custom'] as const;
export type Range = (typeof RANGES)[number];

/** The period lives in the URL, so it survives going into a report and back. */
export const usePeriod = () => {
  const [params, setParams] = useSearchParams();
  const range = RANGES.find((known) => known === params.get('range')) ?? '3m';
  const { from, to } = datesOf(range, params);

  /** Changes some URL parameters; null removes one. */
  const set = (changes: Record<string, string | null>) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        Object.entries(changes).forEach(([key, value]) => {
          if (value === null) next.delete(key);
          else next.set(key, value);
        });
        return next;
      },
      { replace: true }
    );

  return {
    range,
    from,
    to,
    params,
    set,
    rpcParams: { p_start: startOfDay(from).toISOString(), p_end: endOfDay(to).toISOString() },
  };
};

export type Period = ReturnType<typeof usePeriod>;

const datesOf = (range: Range, params: URLSearchParams): { from: Date; to: Date } => {
  const today = new Date();
  if (range === '30d') return { from: subDays(today, 30), to: today };
  if (range === '12m') return { from: subMonths(today, 12), to: today };
  const threeMonths = { from: subMonths(today, 3), to: today };
  if (range === '3m') return threeMonths;
  const from = params.get('from');
  const to = params.get('to');
  return { from: from ? parseISO(from) : threeMonths.from, to: to ? parseISO(to) : threeMonths.to };
};
