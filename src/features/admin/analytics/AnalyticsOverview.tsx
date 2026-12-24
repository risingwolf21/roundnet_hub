import { ListSectionHeader } from '@/components/list/ListParts';
import { AppBar } from '@/components/ui/appbar';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminAnalytics } from '@/tanstack/admin';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGrants } from '../../auth/GrantsContext';
import { PeriodPicker } from './PeriodPicker';
import { type ReportDef, REPORTS, sum } from './reports';
import { type Period, usePeriod } from './usePeriod';

/** Lists every report with its total for the chosen period. */
export const AnalyticsOverview = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useGrants();
  const period = usePeriod();
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div>
      <AppBar title={t('admin.analytics.title')} primaryAction="back" navigateBackPath="/admin" user={user} />
      <main className="flex-1 size-full pb-safe-bottom">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">
          <PeriodPicker period={period} />
          <div className="flex items-baseline justify-between gap-2">
            <ListSectionHeader title={t('admin.analytics.reportsTitle')} />
            <span className="text-xs text-muted-foreground">{dateFormat.formatRange(period.from, period.to)}</span>
          </div>
          <Card className="gap-0 divide-y overflow-hidden py-0">
            {REPORTS.map((report) => (
              <OverviewRow
                key={report.id}
                report={report}
                period={period}
                onClick={() => navigate({ pathname: report.id, search: period.params.toString() })}
              />
            ))}
          </Card>
          <p className="px-1 text-xs text-muted-foreground">{t('admin.analytics.overviewHint')}</p>
        </div>
      </main>
    </div>
  );
};

const OverviewRow = ({ report, period, onClick }: { report: ReportDef; period: Period; onClick: () => void }) => {
  const { t } = useTranslation();
  const Icon = report.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{t(`admin.analytics.reports.${report.id}.title`)}</div>
        <div className="truncate text-xs text-muted-foreground">
          {t(`admin.analytics.reports.${report.id}.description`)}
        </div>
      </div>
      {/* A challenge report has no total before a challenge is picked. */}
      {!report.challenge && <ReportTotal report={report} period={period} />}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
};

const ReportTotal = ({ report, period }: { report: ReportDef; period: Period }) => {
  const { data = [], isLoading } = useAdminAnalytics(report.rpc, period.rpcParams);
  if (isLoading) return <Skeleton className="h-5 w-8" />;
  return <span className="text-base font-bold tabular-nums">{sum(data, report.countField)}</span>;
};
