import { RpcName, useAdminAnalytics, useAnalyticsTableOptions } from '@/tanstack/admin';
import { useGroup } from '@/tanstack/groups';

import { endOfDay, format, parseISO, startOfDay, subDays, subMonths } from 'date-fns';
import { ElementType, ReactNode } from 'react';

import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { AppBar } from '@/components/ui/appbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Field, FieldLabel } from '@/components/ui/field';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useCurrency } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';
import { Beer, CalendarDays, ChartNoAxesColumn, ChevronRight, Megaphone, Trophy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useGrants } from '../auth/GrantsContext';

type Row = Record<string, any>;
type Tile = { value: ReactNode; label: string; warn?: boolean };

type ReportDef = {
  id: string;
  rpc: RpcName;
  icon: ElementType;
  countField: string;
  /** Reports with a group filter (null = all groups). */
  groupFilter?: boolean;
  /** Reports that need a challenge before they can run. */
  challenge?: boolean;
};

const REPORTS: ReportDef[] = [
  {
    id: 'trainers',
    rpc: 'admin_analytics_trainer_ranking',
    icon: Megaphone,
    countField: 'trainer_count',
    groupFilter: true,
  },
  { id: 'attendance', rpc: 'admin_analytics_attendance_ranking', icon: CalendarDays, countField: 'attendance_count' },
  { id: 'drinks', rpc: 'admin_analytics_drinks_ranking', icon: Beer, countField: 'drinks_count' },
  {
    id: 'inactive',
    rpc: 'admin_challenge_zero_points_candidates',
    icon: Trophy,
    countField: 'attendance_count',
    challenge: true,
  },
];

const RANGES = ['30d', '3m', '12m', 'custom'] as const;
type Range = (typeof RANGES)[number];

const sum = (rows: Row[], field: string) => rows.reduce((s, r) => s + Number(r[field] ?? 0), 0);

const initials = (name?: string | null) =>
  (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || '?';

/** The period lives in the URL, so it survives going into a report and back. */
const usePeriod = () => {
  const [params, setParams] = useSearchParams();
  const range = (RANGES as readonly string[]).includes(params.get('range') ?? '')
    ? (params.get('range') as Range)
    : '3m';
  const today = new Date();
  const presetFrom =
    range === '30d' ? subDays(today, 30) : range === '12m' ? subMonths(today, 12) : subMonths(today, 3);
  const from = range === 'custom' && params.get('from') ? parseISO(params.get('from')!) : presetFrom;
  const to = range === 'custom' && params.get('to') ? parseISO(params.get('to')!) : today;

  const set = (patch: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)));
        return next;
      },
      { replace: true }
    );

  return {
    range,
    from,
    to,
    params,
    set,
    rpcParams: { p_start: startOfDay(from).toISOString(), p_end: endOfDay(to).toISOString() },
  };
};

const PeriodPicker = ({ period }: { period: ReturnType<typeof usePeriod> }) => {
  const { t } = useTranslation();
  const { range, from, to, set } = period;
  const iso = (d: Date) => format(d, 'yyyy-MM-dd');

  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl<Range>
        ariaLabel={t('admin.analytics.period')}
        value={range}
        onChange={(value) =>
          set(
            value === 'custom' ? { range: value, from: iso(from), to: iso(to) } : { range: value, from: null, to: null }
          )
        }
        options={RANGES.map((value) => ({ value, label: t(`admin.analytics.ranges.${value}`) }))}
      />
      {range === 'custom' && (
        <div className="grid grid-cols-2 gap-2">
          <Field>
            <FieldLabel htmlFor="analytics-from">{t('admin.analytics.from')}</FieldLabel>
            <DatePicker
              id="analytics-from"
              value={from}
              onValueChange={(d) => d && set({ from: iso(d) })}
              dateFormat="PP"
              className="w-full"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="analytics-to">{t('admin.analytics.to')}</FieldLabel>
            <DatePicker
              id="analytics-to"
              value={to}
              onValueChange={(d) => d && set({ to: iso(d) })}
              dateFormat="PP"
              className="w-full"
            />
          </Field>
        </div>
      )}
    </div>
  );
};

const ReportRow = ({ report, rpcParams, onClick }: { report: ReportDef; rpcParams: Row; onClick: () => void }) => {
  const { t } = useTranslation();
  const { data = [], isLoading } = useAdminAnalytics(report.rpc, rpcParams, !report.challenge);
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
      {!report.challenge &&
        (isLoading ? (
          <Skeleton className="h-5 w-8" />
        ) : (
          <span className="text-base font-bold tabular-nums">{sum(data, report.countField)}</span>
        ))}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
};

const Overview = () => {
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
              <ReportRow
                key={report.id}
                report={report}
                rpcParams={period.rpcParams}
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

const ChallengeSelect = ({ value, onChange }: { value: string | null; onChange: (id: string) => void }) => {
  const { t } = useTranslation();
  const { data = [] } = useAnalyticsTableOptions('challenge', 'name');

  return (
    <Field>
      <FieldLabel htmlFor="analytics-challenge">{t('admin.analytics.selectChallenge')}</FieldLabel>
      <Select id="analytics-challenge" value={value ?? undefined} onValueChange={(v) => v && onChange(v as string)}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={t('admin.analytics.selectChallenge')} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {data.map((x: any) => (
              <SelectItem key={x.id} value={x.id.toString()}>
                {x.name}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
};

const GroupFilter = ({ groupId, onChange }: { groupId: string | null; onChange: (id: string | null) => void }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { data: group } = useGroup(groupId ?? undefined);

  return (
    <Field>
      <FieldLabel htmlFor="analytics-group">{t('admin.analytics.group')}</FieldLabel>
      <div className="flex gap-2">
        <Button
          id="analytics-group"
          variant="outline"
          className="min-w-0 flex-1 justify-between font-normal"
          onClick={async () => {
            const result = await dialogs.selectGroup([], groupId);
            if (result) onChange(result.id);
          }}
        >
          <span className="truncate">{groupId ? (group?.name ?? '…') : t('admin.analytics.allGroups')}</span>
          <ChevronRight className="text-muted-foreground" />
        </Button>
        {groupId && (
          <Button
            variant="outline"
            size="icon-lg"
            aria-label={t('admin.analytics.allGroups')}
            onClick={() => onChange(null)}
          >
            <X />
          </Button>
        )}
      </div>
    </Field>
  );
};

const Report = ({ report }: { report: ReportDef }) => {
  const { t, i18n } = useTranslation();
  const { user } = useGrants();
  const currency = useCurrency();
  const period = usePeriod();
  const groupId = report.groupFilter ? period.params.get('group') : null;
  const challengeId = report.challenge ? period.params.get('challenge') : null;
  const ready = !report.challenge || !!challengeId;
  const rpcParams = {
    ...period.rpcParams,
    ...(groupId ? { p_group: groupId } : {}),
    ...(challengeId ? { p_challenge_id: challengeId } : {}),
  };

  const { data = [], isLoading, isError, refetch } = useAdminAnalytics(report.rpc, rpcParams, ready);
  const withoutTrainer = useAdminAnalytics(
    'admin_analytics_trainings_without_trainer',
    rpcParams,
    report.id === 'trainers'
  );
  const dayFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const total = sum(data, report.countField);
  const people = data.length;
  const average = people ? (total / people).toLocaleString(i18n.resolvedLanguage, { maximumFractionDigits: 1 }) : '0';
  const tiles: Tile[] =
    {
      trainers: [
        { value: total, label: t('admin.analytics.tiles.trainings') },
        { value: people, label: t('admin.analytics.tiles.trainers') },
        {
          value: (withoutTrainer.data as unknown as number) ?? '–',
          label: t('admin.analytics.tiles.withoutTrainer'),
          warn: Number(withoutTrainer.data) > 0,
        },
      ],
      attendance: [
        { value: total, label: t('admin.analytics.tiles.visits') },
        { value: people, label: t('admin.analytics.tiles.people') },
        { value: average, label: t('admin.analytics.tiles.average') },
      ],
      drinks: [
        { value: total, label: t('admin.analytics.tiles.drinks') },
        { value: people, label: t('admin.analytics.tiles.people') },
        { value: currency(sum(data, 'total_spend')), label: t('admin.analytics.tiles.spend') },
      ],
      inactive: [
        { value: people, label: t('admin.analytics.tiles.people') },
        { value: total, label: t('admin.analytics.tiles.visits') },
        { value: average, label: t('admin.analytics.tiles.average') },
      ],
    }[report.id] ?? [];

  const subline = (row: Row) => {
    if (report.id === 'trainers')
      return t('admin.analytics.lastTrained', { date: dayFormat.format(new Date(row.last_trained)) });
    if (report.id === 'drinks') return currency(row.total_spend);
    return null;
  };

  const max = Math.max(1, ...data.map((r) => Number(r[report.countField] ?? 0)));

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

          {!ready ? (
            <Empty className="mt-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Trophy />
                </EmptyMedia>
                <EmptyTitle>{t('admin.analytics.pickChallenge')}</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : isError ? (
            <ListError
              title={t('admin.analytics.loadError')}
              retryLabel={t('admin.analytics.retry')}
              onRetry={() => refetch()}
            />
          ) : isLoading ? (
            <ListSkeleton rows={4} />
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                {tiles.map((tile) => (
                  <Card key={tile.label} className="gap-0 px-3 py-2.5">
                    <div className={cn('truncate text-xl font-bold tabular-nums', tile.warn && 'text-warning')}>
                      {tile.value}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{tile.label}</div>
                  </Card>
                ))}
              </div>

              {data.length === 0 ? (
                <Empty className="mt-4">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <ChartNoAxesColumn />
                    </EmptyMedia>
                    <EmptyTitle>{t('admin.analytics.emptyTitle')}</EmptyTitle>
                    <EmptyDescription>{t('admin.analytics.emptyDescription')}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <Card
                  className="gap-0 divide-y overflow-hidden py-0"
                  aria-label={t(`admin.analytics.reports.${report.id}.title`)}
                >
                  {data.map((row, i) => {
                    const count = Number(row[report.countField] ?? 0);
                    const sub = subline(row);
                    return (
                      <div key={row.user_id ?? `${row.user_name}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                        <span className="w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-muted-foreground">
                          {i + 1}
                        </span>
                        <Avatar className="size-8">
                          <AvatarFallback className="text-xs">{initials(row.user_name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{row.user_name ?? '–'}</div>
                          {sub && <div className="truncate text-xs text-muted-foreground">{sub}</div>}
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{ width: `${(count / max) * 100}%` }}
                            />
                          </div>
                        </div>
                        <span className="min-w-7 text-right text-base font-bold tabular-nums">{count}</span>
                      </div>
                    );
                  })}
                </Card>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
};

const AdminAnalytics = () => {
  const { report } = useParams();
  const def = REPORTS.find((r) => r.id === report);
  if (report && !def) return <NotFound />;
  return def ? <Report key={def.id} report={def} /> : <Overview />;
};

const NotFound = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ChartNoAxesColumn />
        </EmptyMedia>
        <EmptyTitle>{t('admin.analytics.notFound')}</EmptyTitle>
      </EmptyHeader>
      <Button variant="outline" onClick={() => navigate('/admin/analytics')}>
        {t('admin.analytics.title')}
      </Button>
    </Empty>
  );
};

export default AdminAnalytics;
