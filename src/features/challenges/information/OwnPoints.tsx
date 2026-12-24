import { cn } from '@/lib/utils';
import type { ChallengePointsView } from '@/types/supabaseTypes';
import { isSameDay, isSameWeek } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { rankLeaderboard } from '../ChallengeLeaderboard';

/** My points, rank and how many points I may still enter. For ended challenges my result. */
export const OwnPoints = ({
  challenge,
  ended,
  now,
  entries,
  leaderboard,
  isLeaderboardLoading,
  userId,
}: {
  challenge: Challenge;
  ended: boolean;
  now: Date;
  /** My entries in this challenge. */
  entries: ChallengeStats[];
  leaderboard: ChallengePointsView[];
  isLeaderboardLoading: boolean;
  userId: string;
}) => {
  const { t } = useTranslation();
  const place = rankLeaderboard(leaderboard).find((ranked) => ranked.entry.user === userId)?.place;
  const hasRank = place !== undefined;

  if (ended && !hasRank && !isLeaderboardLoading) {
    return <p className="px-1 text-xs text-muted-foreground">{t('challenge.info.notParticipated')}</p>;
  }
  const today = entries.filter((entry) => isSameDay(new Date(entry.created_at), now));
  const thisWeek = entries.filter((entry) => isSameWeek(new Date(entry.created_at), now, { weekStartsOn: 1 }));
  return (
    <>
      <section
        aria-label={t(ended ? 'challenge.info.yourResult' : 'challenge.info.yourProgress')}
        className={cn('grid gap-2', hasRank && !ended ? 'grid-cols-3' : 'grid-cols-2')}
      >
        <Stat label={t('challenge.info.yourPoints')} value={sumPoints(entries)} />
        {hasRank && <Stat label={t('challenge.info.yourRank')} value={`#${place + 1}`} />}
        {!ended && (
          <Stat label={t('challenge.info.today')} value={sumPoints(today)} limit={challenge.max_points_per_day} />
        )}
      </section>
      {!ended && !!challenge.max_points_per_week && (
        <p className="px-1 text-xs text-muted-foreground">
          {t('challenge.info.thisWeek', { count: sumPoints(thisWeek), max: challenge.max_points_per_week })}
        </p>
      )}
    </>
  );
};

const sumPoints = (entries: ChallengeStats[]) => entries.reduce((sum, entry) => sum + entry.count, 0);

const Stat = ({ label, value, limit }: { label: string; value: string | number; limit?: number | null }) => (
  <div className="flex flex-col items-center rounded-lg bg-muted px-2 py-2 text-center">
    <span className="text-xl font-bold tabular-nums">
      {value}
      {!!limit && <span className="text-sm font-medium text-muted-foreground"> / {limit}</span>}
    </span>
    <span className="text-xs text-muted-foreground">{label}</span>
  </div>
);
