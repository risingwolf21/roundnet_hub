import { Card } from '@/components/ui/card';
import { useCurrency } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { type ReportDef, type ReportRow, sum } from './reports';

/** Three totals above the ranking; which ones depends on the report. */
export const ReportTiles = ({
  report,
  rows,
  trainingsWithoutTrainer,
}: {
  report: ReportDef;
  rows: ReportRow[];
  /** Only for the trainer report; undefined while loading. */
  trainingsWithoutTrainer: number | undefined;
}) => {
  const { t, i18n } = useTranslation();
  const formatCurrency = useCurrency();
  const total = sum(rows, report.countField);
  const people = rows.length;
  const average = people ? total / people : 0;

  const totalTile = (label: string) => <Tile value={total} label={label} />;
  const peopleTile = <Tile value={people} label={t('admin.analytics.tiles.people')} />;
  const averageTile = (
    <Tile
      value={average.toLocaleString(i18n.resolvedLanguage, { maximumFractionDigits: 1 })}
      label={t('admin.analytics.tiles.average')}
    />
  );

  return (
    <div className="grid grid-cols-3 gap-2">
      {report.id === 'trainers' && (
        <>
          {totalTile(t('admin.analytics.tiles.trainings'))}
          <Tile value={people} label={t('admin.analytics.tiles.trainers')} />
          <Tile
            value={trainingsWithoutTrainer ?? '–'}
            label={t('admin.analytics.tiles.withoutTrainer')}
            warn={Number(trainingsWithoutTrainer) > 0}
          />
        </>
      )}
      {report.id === 'attendance' && (
        <>
          {totalTile(t('admin.analytics.tiles.visits'))}
          {peopleTile}
          {averageTile}
        </>
      )}
      {report.id === 'drinks' && (
        <>
          {totalTile(t('admin.analytics.tiles.drinks'))}
          {peopleTile}
          <Tile value={formatCurrency(sum(rows, 'total_spend'))} label={t('admin.analytics.tiles.spend')} />
        </>
      )}
      {report.id === 'inactive' && (
        <>
          {peopleTile}
          {totalTile(t('admin.analytics.tiles.visits'))}
          {averageTile}
        </>
      )}
    </div>
  );
};

const Tile = ({ value, label, warn }: { value: ReactNode; label: string; warn?: boolean }) => (
  <Card className="gap-0 px-3 py-2.5">
    <div className={cn('truncate text-xl font-bold tabular-nums', warn && 'text-warning')}>{value}</div>
    <div className="truncate text-xs text-muted-foreground">{label}</div>
  </Card>
);
