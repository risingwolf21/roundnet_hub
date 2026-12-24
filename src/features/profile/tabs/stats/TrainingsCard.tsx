import { Button } from '@/components/ui/button';
import { useGrants } from '@/features/auth/GrantsContext';
import type { useMyTrainingStats } from '@/tanstack/events';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { EmptyCard, Headline, StatsCard } from './StatsParts';
import { VisitsBar, VisitsChart } from './VisitsChart';

type TrainingStats = NonNullable<ReturnType<typeof useMyTrainingStats>['data']>[number];

/** Visited trainings of one year, or of all years together (year null). */
export const TrainingsCard = ({ stats, year }: { stats: TrainingStats[]; year: number | null }) => {
  const { t, i18n } = useTranslation();
  const selected = stats.find((row) => row.year === year);
  if (!selected) return <NoTrainings year={year} />;

  const bars = year === null ? barsPerYear(stats) : barsPerMonth(selected.month_counts, i18n.resolvedLanguage);
  const comparison = compareToYearBefore(t, selected);
  return (
    <StatsCard title={t('profile.stats.trainings')}>
      <Headline
        value={selected.attended}
        label={comparison ? t('profile.stats.attendedCompared', { comparison }) : t('profile.stats.attended')}
      />
      {/* A single year would be one wide bar that says nothing. */}
      {bars.length > 1 && <VisitsChart bars={bars} />}
      <div className="grid grid-cols-2 gap-2">
        <Fact
          value={t('profile.stats.weeks', { count: selected.longest_streak_weeks })}
          label={t('profile.stats.longestStreak')}
        />
        <Fact value={selected.top_title} label={t('profile.stats.mostVisited', { count: selected.top_count })} />
      </div>
    </StatsCard>
  );
};

const NoTrainings = ({ year }: { year: number | null }) => {
  const { t } = useTranslation();
  const { hasFeat } = useGrants();
  const navigate = useNavigate();
  return (
    <EmptyCard
      title={year === null ? t('profile.stats.noTrainings') : t('profile.stats.noTrainingsIn', { year })}
      hint={t('profile.stats.noTrainingsHint')}
      action={
        hasFeat('events') && (
          <Button onClick={() => navigate('/training/list')}>{t('profile.stats.toTrainings')}</Button>
        )
      }
    />
  );
};

const Fact = ({ value, label }: { value: string; label: string }) => (
  <div className="min-w-0 rounded-lg bg-muted px-2 py-2.5">
    <p className="line-clamp-2 text-sm font-semibold break-words">{value}</p>
    <p className="text-xs text-muted-foreground">{label}</p>
  </div>
);

/** "6 more than 2025"; the running year is compared with the year before up to the same day. */
const compareToYearBefore = (t: TFunction, { year, attended, attended_year_before }: TrainingStats) => {
  // Without visits the year before there is nothing to compare with, e.g. in the first year.
  if (year === null || attended_year_before === 0) return null;
  const isRunningYear = year === new Date().getFullYear();
  const period = isRunningYear ? t('profile.stats.sameTimeIn', { year: year - 1 }) : year - 1;
  const difference = attended - attended_year_before;
  if (difference === 0) return t('profile.stats.same', { period });
  if (difference > 0) return t('profile.stats.more', { count: difference, period });
  return t('profile.stats.fewer', { count: -difference, period });
};

const barsPerMonth = (monthCounts: number[], language?: string): VisitsBar[] => {
  const letter = new Intl.DateTimeFormat(language, { month: 'narrow' });
  const name = new Intl.DateTimeFormat(language, { month: 'long' });
  return monthCounts.map((visits, month) => {
    // Any year does, only the month is shown.
    const date = new Date(2000, month, 1);
    return { label: letter.format(date), name: name.format(date), visits };
  });
};

const barsPerYear = (stats: TrainingStats[]): VisitsBar[] =>
  stats
    .flatMap(({ year, attended }) =>
      year === null ? [] : [{ label: String(year), name: String(year), visits: attended }]
    )
    .reverse(); // They come newest first.
