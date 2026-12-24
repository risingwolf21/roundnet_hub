import { ListError, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { useExpandRecurrences, useSeriesOverview } from '@/tanstack/events';
import { addWeeks } from 'date-fns';
import { CalendarClock, CalendarSync, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import { CompareSeries } from './recurring/CompareSeries';
import { GRID_WEEKS, gridWeeks } from './recurring/seriesGrid';
import { groupsOf, SeriesRow, toSeriesRows } from './recurring/seriesRows';
import { SeriesLegend, SeriesTable } from './recurring/SeriesTable';

/**
 * Overview of all event series with their events of the next weeks. The files in recurring/ hold the parts:
 * seriesRows.ts prepares the texts, seriesGrid.ts the week columns, SeriesTable and CompareSeries draw them.
 */
const RecurringEvents = () => {
  const { t, i18n } = useTranslation();
  const { user } = useGrants();
  // eslint-disable-next-line @eslint-react/naming-convention/use-state
  const [now] = useState(() => new Date());
  const weeks = useMemo(() => gridWeeks(now), [now]);
  const { data: series = [], isLoading, error, refetch } = useSeriesOverview(weeks[0], addWeeks(weeks[0], GRID_WEEKS));
  const rows = useMemo(
    () => toSeriesRows(series, { weeks, now, language: i18n.resolvedLanguage, t }),
    [series, weeks, now, t, i18n.resolvedLanguage]
  );

  const content = () => {
    if (isLoading) return <ListSkeleton rows={4} />;
    if (error) {
      return (
        <ListError
          title={t('events.recurring.loadError')}
          description={error instanceof Error ? error.message : undefined}
          retryLabel={t('events.recurring.retry')}
          onRetry={() => refetch()}
        />
      );
    }
    if (rows.length === 0) return <NoSeries />;
    return <SeriesOverview rows={rows} weeks={weeks} />;
  };

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('events.recurring.title')} primaryAction="back" user={user} />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh
          onRefresh={async () => {
            await refetch();
          }}
        >
          <div
            className="@container mx-auto flex w-full max-w-5xl flex-col gap-3 p-3"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            <CreateEventsCard seriesCount={rows.length} />
            {content()}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

/** The number of series, and a button that creates their next events right away. */
const CreateEventsCard = ({ seriesCount }: { seriesCount: number }) => {
  const { t } = useTranslation();
  const createEvents = useExpandRecurrences();

  const create = () =>
    createEvents.mutate(undefined, {
      onSuccess: ({ processed }) => toast.success(t('events.recurring.seriesUpdatedToast', { processed })),
      onError: () => toast.error(t('events.recurring.createError')),
    });

  return (
    <section className="flex items-start gap-3 rounded-xl border bg-card p-3">
      <CalendarClock className="mt-0.5 size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">
          {t('events.recurring.summary', { count: seriesCount, weeks: GRID_WEEKS })}
        </div>
        <div className="text-xs text-muted-foreground">{t('events.recurring.description')}</div>
      </div>
      <Button variant="outline" disabled={createEvents.isPending} onClick={create}>
        {createEvents.isPending ? <Spinner /> : <RefreshCw />}
        {t('events.recurring.create')}
      </Button>
    </section>
  );
};

const NoSeries = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CalendarSync />
        </EmptyMedia>
        <EmptyTitle>{t('events.recurring.empty')}</EmptyTitle>
        <EmptyDescription>{t('events.recurring.emptyDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

const ALL_GROUPS = 'all';

/** Group filter, comparison and the table with the series left after both. */
const SeriesOverview = ({ rows, weeks }: { rows: SeriesRow[]; weeks: Date[] }) => {
  const { t } = useTranslation();
  const [groupFilter, setGroupFilter] = useState(ALL_GROUPS);
  const [comparing, setComparing] = useState(false);
  const [pickedIds, setPickedIds] = useState<string[]>([]);

  const groups = groupsOf(rows);
  const rowsInGroup = rows.filter((row) => groupFilter === ALL_GROUPS || row.group?.id === groupFilter);
  // While comparing with nothing picked yet, all series stay visible.
  const shownRows =
    comparing && pickedIds.length > 0 ? rowsInGroup.filter((row) => pickedIds.includes(row.id)) : rowsInGroup;

  return (
    <>
      {groups.length > 1 && (
        <SegmentedControl
          ariaLabel={t('events.recurring.groupFilter')}
          value={groupFilter}
          onChange={setGroupFilter}
          options={[
            { value: ALL_GROUPS, label: t('events.recurring.allGroups'), count: rows.length },
            ...groups.map((group) => ({ value: group.id, label: group.name, count: group.count })),
          ]}
        />
      )}
      <CompareSeries
        rows={rowsInGroup}
        shownCount={shownRows.length}
        comparing={comparing}
        onComparingChange={setComparing}
        pickedIds={pickedIds}
        onPickedChange={setPickedIds}
      />
      <SeriesTable rows={shownRows} weeks={weeks} />
      <SeriesLegend />
    </>
  );
};

export default RecurringEvents;
