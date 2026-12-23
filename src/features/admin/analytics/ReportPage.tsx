import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { AppBar } from '@/components/ui/appbar';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useAdminAnalytics } from '@/tanstack/admin';
import { ChartNoAxesColumn, Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../../auth/GrantsContext';
import { PeriodPicker } from './PeriodPicker';
import { Ranking } from './Ranking';
import { ChallengeSelect, GroupFilter } from './ReportFilters';
import { ReportTiles } from './ReportTiles';
import type { ReportDef } from './reports';
import { usePeriod } from './usePeriod';

/** One report: its filters, the totals as tiles, and the people ranked by their number. */
export const ReportPage = ({ report }: { report: ReportDef }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const period = usePeriod();
  const groupId = report.groupFilter ? period.params.get('group') : null;
  const challengeId = report.challenge ? period.params.get('challenge') : null;
  const rpcParams = {
    ...period.rpcParams,
    ...(groupId ? { p_group: groupId } : {}),
    ...(challengeId ? { p_challenge_id: challengeId } : {}),
  };

  return (
    <div>
      <AppBar
        title={t(`admin.analytics.reports.${report.id}.title`)}
        primaryAction="back"
        navigateBackPath={`/admin/analytics?${period.params.toString()}`}
        user={user}
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">
          <PeriodPicker period={period} />
          {report.groupFilter && <GroupFilter groupId={groupId} onChange={(id) => period.set({ group: id })} />}
          {report.challenge && <ChallengeSelect value={challengeId} onChange={(id) => period.set({ challenge: id })} />}
          {report.challenge && !challengeId ? (
            <PickChallenge />
          ) : (
            <ReportResult report={report} rpcParams={rpcParams} />
          )}
        </div>
      </main>
    </div>
  );
};

const ReportResult = ({ report, rpcParams }: { report: ReportDef; rpcParams: Record<string, string> }) => {
  const { t } = useTranslation();
  const { data: rows = [], isLoading, isError, refetch } = useAdminAnalytics(report.rpc, rpcParams);
  const withoutTrainer = useAdminAnalytics(
    'admin_analytics_trainings_without_trainer',
    rpcParams,
    report.id === 'trainers'
  );

  if (isError) {
    return (
      <ListError
        title={t('admin.analytics.loadError')}
        retryLabel={t('admin.analytics.retry')}
        onRetry={() => refetch()}
      />
    );
  }
  if (isLoading) return <ListSkeleton rows={4} />;
  return (
    <>
      <ReportTiles
        report={report}
        rows={rows}
        // Unlike the reports, this database function returns a single number.
        trainingsWithoutTrainer={withoutTrainer.data as unknown as number | undefined}
      />
      {rows.length === 0 ? <NobodyFound /> : <Ranking report={report} rows={rows} />}
    </>
  );
};

const PickChallenge = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Trophy />
        </EmptyMedia>
        <EmptyTitle>{t('admin.analytics.pickChallenge')}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
};

const NobodyFound = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-4">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ChartNoAxesColumn />
        </EmptyMedia>
        <EmptyTitle>{t('admin.analytics.emptyTitle')}</EmptyTitle>
        <EmptyDescription>{t('admin.analytics.emptyDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};
