import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { useCurrency } from '@/hooks/useCurrency';
import { useTranslation } from 'react-i18next';
import type { ReportDef, ReportRow } from './reports';

/** The people of a report in order, each with a bar compared to the first. */
export const Ranking = ({ report, rows }: { report: ReportDef; rows: ReportRow[] }) => {
  const { t } = useTranslation();
  const detail = useRowDetail(report);
  const countOf = (row: ReportRow) => Number(row[report.countField] ?? 0);
  const highest = Math.max(1, ...rows.map(countOf));

  return (
    <Card className="gap-0 divide-y overflow-hidden py-0" aria-label={t(`admin.analytics.reports.${report.id}.title`)}>
      {rows.map((row, index) => (
        <PersonRow
          key={row.user_id ?? `${row.user_name}-${index}`}
          place={index + 1}
          name={row.user_name}
          detail={detail(row)}
          count={countOf(row)}
          highest={highest}
        />
      ))}
    </Card>
  );
};

const PersonRow = ({
  place,
  name,
  detail,
  count,
  highest,
}: {
  place: number;
  name: string | null;
  detail: string | null;
  count: number;
  highest: number;
}) => (
  <div className="flex items-center gap-3 px-4 py-2.5">
    <span className="w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-muted-foreground">{place}</span>
    <Avatar className="size-8">
      <AvatarFallback className="text-xs">{initials(name)}</AvatarFallback>
    </Avatar>
    <div className="min-w-0 flex-1">
      <div className="truncate text-sm font-medium">{name ?? '–'}</div>
      {detail && <div className="truncate text-xs text-muted-foreground">{detail}</div>}
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${(count / highest) * 100}%` }} />
      </div>
    </div>
    <span className="min-w-7 text-right text-base font-bold tabular-nums">{count}</span>
  </div>
);

/** The small line below a name: the last training of a trainer, or the money spent on drinks. */
const useRowDetail = (report: ReportDef) => {
  const { t, i18n } = useTranslation();
  const formatCurrency = useCurrency();
  const dayFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return (row: ReportRow): string | null => {
    if (report.id === 'trainers') {
      return t('admin.analytics.lastTrained', { date: dayFormat.format(new Date(row.last_trained)) });
    }
    if (report.id === 'drinks') return formatCurrency(row.total_spend);
    return null;
  };
};

/** "Lena Marie Hoffmann" → "LM", "?" without a name. */
const initials = (name: string | null) => {
  const words = (name ?? '').split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((word) => word[0]);
  return letters.join('').toUpperCase() || '?';
};
