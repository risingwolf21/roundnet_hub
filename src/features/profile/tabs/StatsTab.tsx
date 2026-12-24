import { ListError, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { useGrants } from '@/features/auth/GrantsContext';
import { useMyTrainingStats } from '@/tanstack/events';
import { useMyMatchStats } from '@/tanstack/games';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MatchesCard } from './stats/MatchesCard';
import { TrainingsCard } from './stats/TrainingsCard';

const ALL_YEARS = 'all';

/** "Meine Statistik": the user's own trainings and, with the games feature, matches; by calendar year or in total. */
export const StatsTab = () => {
  const { t } = useTranslation();
  const { hasFeat } = useGrants();
  const hasGames = hasFeat('games');
  const trainings = useMyTrainingStats();
  const matches = useMyMatchStats(hasGames);

  const thisYear = new Date().getFullYear();
  const [period, setPeriod] = useState(String(thisYear));
  const year = period === ALL_YEARS ? null : Number(period);

  if (trainings.isLoading || matches.isLoading) return <ListSkeleton />;
  // Data from an earlier visit stays on screen when reloading it fails.
  if (!trainings.data || (hasGames && !matches.data)) {
    return (
      <ListError
        title={t('profile.stats.loadError')}
        retryLabel={t('common.retry')}
        onRetry={() => {
          trainings.refetch();
          if (hasGames) matches.refetch();
        }}
      />
    );
  }

  const years = yearsWithData(thisYear, [...trainings.data, ...(matches.data ?? [])]);
  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl
        ariaLabel={t('profile.stats.period')}
        value={period}
        onChange={setPeriod}
        options={[
          ...years.map((option) => ({ value: String(option), label: String(option) })),
          { value: ALL_YEARS, label: t('profile.stats.allYears') },
        ]}
      />
      <TrainingsCard stats={trainings.data} year={year} />
      {hasGames && <MatchesCard stats={matches.data?.find((row) => row.year === year)} year={year} />}
      <p className="px-1 text-center text-xs text-muted-foreground">{t('profile.stats.onlyYou')}</p>
    </div>
  );
};

/** Newest first; the running year is always there, also before its first training. */
const yearsWithData = (thisYear: number, rows: { year: number | null }[]) => {
  const years = rows.flatMap((row) => (row.year === null ? [] : [row.year]));
  return [...new Set([thisYear, ...years])].sort((first, second) => second - first);
};
