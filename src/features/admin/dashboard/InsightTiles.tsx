import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Has } from '@/hooks/useGrants';
import { useAdminAnalytics } from '@/tanstack/admin';
import { useEvents } from '@/tanstack/events';
import type { EventsUserView } from '@/types/supabaseTypes';
import { format, startOfMonth, subDays } from 'date-fns';
import { AlertCircle, CalendarClock, Volleyball } from 'lucide-react';
import { type ElementType, type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { AttendanceSparkline } from './AttendanceSparkline';

const TREND_DAYS = 30;

/** The last training, the attendance of the last weeks and how many people came this month. */
export const InsightTiles = () => (
  // Wider screens show the insights as one row of tiles.
  <div className="grid gap-4 lg:grid-cols-3">
    <Has perm="event.manage.attendees">
      <LastTrainingTile />
      <AttendanceTrendTile />
    </Has>
    <Has perm="admin.analytics.view">
      <MonthlyActivityTile />
    </Has>
  </div>
);

const LastTrainingTile = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: pastEvents = [], isLoading, isError } = useEvents('past');
  const training = pastEvents.find((event) => !event.isCancelled);

  const content = () => {
    if (isLoading) return <Skeleton className="h-9 w-16" />;
    if (isError) return <LoadFailed />;
    if (!training) return <NoData>{t('admin.dashboard.noEvent')}</NoData>;
    return <TrainingSummary training={training} />;
  };
  return (
    <Tile
      icon={Volleyball}
      title={t('admin.dashboard.lastTraining')}
      onClick={() => training && navigate(`/training/event/${training.id}`)}
    >
      {content()}
    </Tile>
  );
};

const TrainingSummary = ({ training }: { training: EventsUserView }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-end justify-between gap-2">
      <div>
        <div className="text-3xl font-bold">
          {training.attending_count ?? 0}
          {training.maxAttendees != null && (
            <span className="text-base font-normal text-muted-foreground">
              {' / '}
              {training.maxAttendees}
            </span>
          )}
        </div>
        <div className="text-xs text-muted-foreground mt-1">{t('admin.dashboard.lastTrainingDesc')}</div>
      </div>
      <div className="text-right text-xs text-muted-foreground shrink-0">
        <div className="font-medium text-foreground text-sm">{training.title}</div>
        <div>{format(new Date(training.startingDateTime), 'dd.MM.yy')}</div>
      </div>
    </div>
  );
};

const AttendanceTrendTile = () => {
  const { t } = useTranslation();
  const { data: pastEvents = [], isLoading, isError } = useEvents('past');
  const trendStart = subDays(new Date(), TREND_DAYS);
  const events = pastEvents
    .filter((event) => !event.isCancelled && new Date(event.startingDateTime) >= trendStart)
    .toSorted((a, b) => a.startingDateTime.localeCompare(b.startingDateTime));

  const content = () => {
    if (isLoading) return <Skeleton className="h-12 w-full" />;
    if (isError) return <LoadFailed />;
    if (events.length < 2) return <NoData>{t('admin.dashboard.noTrendData')}</NoData>;
    return <AttendanceSparkline events={events} />;
  };
  return (
    <Tile icon={Volleyball} title={t('admin.dashboard.attendanceTrend')}>
      {content()}
    </Tile>
  );
};

const MonthlyActivityTile = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const thisMonth = useMemo(() => {
    const today = new Date();
    return { p_start: format(startOfMonth(today), 'yyyy-MM-dd'), p_end: format(today, 'yyyy-MM-dd') };
  }, []);
  const { data: people = [], isLoading, isError } = useAdminAnalytics('admin_analytics_attendance_ranking', thisMonth);

  const content = () => {
    if (isLoading) return <Skeleton className="h-9 w-16 mb-1" />;
    if (isError) return <LoadFailed />;
    return <div className="text-3xl font-bold">{people.length}</div>;
  };
  return (
    <Tile
      icon={CalendarClock}
      title={t('admin.dashboard.monthlyActivity')}
      onClick={() => navigate('/admin/analytics')}
    >
      {content()}
      <div className="text-xs text-muted-foreground mt-1">{t('admin.dashboard.monthlyActivityDesc')}</div>
    </Tile>
  );
};

const Tile = ({
  icon: Icon,
  title,
  onClick,
  children,
}: {
  icon: ElementType;
  title: string;
  onClick?: () => void;
  children: ReactNode;
}) => (
  <Card
    className={onClick && 'cursor-pointer transition-all hover:ring-primary/30 active:scale-[0.98]'}
    onClick={onClick}
  >
    <CardHeader>
      <div className="flex items-center gap-2">
        <Icon className="size-4 text-muted-foreground" />
        <CardTitle className="text-sm">{title}</CardTitle>
      </div>
    </CardHeader>
    <CardContent className="pt-0">{children}</CardContent>
  </Card>
);

const LoadFailed = () => (
  <div className="flex items-center gap-1 text-destructive/80 text-sm">
    <AlertCircle className="size-3.5" />–
  </div>
);

const NoData = ({ children }: { children: ReactNode }) => (
  <span className="text-muted-foreground text-sm">{children}</span>
);
