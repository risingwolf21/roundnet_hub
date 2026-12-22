import { ListSectionHeader } from '@/components/list/ListParts';
import { useCurrency } from '@/hooks/useCurrency';
import type { HistoryWithPayment } from '@/repository/DrinkRepository';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { HistoryEntryRow } from './HistoryEntryRow';

/** The drinks of one day, with their sum below when there are several. */
export const HistoryDay = ({
  day,
  today,
  entries,
  onEdit,
}: {
  /** "2026-12-22" */
  day: string;
  today: Date;
  entries: HistoryWithPayment[];
  onEdit: (entry: HistoryWithPayment) => void;
}) => {
  const { t, i18n } = useTranslation();
  const formatCurrency = useCurrency();
  const total = entries.filter((entry) => !entry.voucher).reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader
        title={dayTitle(parseISO(day), today, i18n.resolvedLanguage)}
        className="px-0 pt-1 first-letter:uppercase"
      />
      {entries.map((entry) => (
        <HistoryEntryRow key={entry.id} entry={entry} onEdit={() => onEdit(entry)} />
      ))}
      {entries.length > 1 && total > 0 && (
        <div className="px-2 text-right text-xs text-muted-foreground">
          {t('drinks.history.dayTotal', { total: formatCurrency(total) })}
        </div>
      )}
    </section>
  );
};

/** "today", "yesterday", else the full date. */
const dayTitle = (date: Date, today: Date, language: string | undefined) => {
  const daysFromToday = differenceInCalendarDays(date, today);
  if (daysFromToday === 0 || daysFromToday === -1) {
    return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(daysFromToday, 'day');
  }
  return new Intl.DateTimeFormat(language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
};
