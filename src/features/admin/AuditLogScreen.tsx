import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl, sideBar } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { AuditEntry } from '@/repository/AdminUsersRepository';
import { useInfiniteAuditLog } from '@/tanstack/admin';
import { differenceInCalendarDays, format } from 'date-fns';
import { ArrowRight, CalendarDays, Euro, History, KeyRound, LucideIcon, Search, Swords, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { groupBy } from '../../utils';
import { useGrants } from '../auth/GrantsContext';

type Area = 'money' | 'keys' | 'members' | 'rights' | 'events' | 'games' | 'other';

const AREAS: Record<Area, { icon: LucideIcon; tables: string[] }> = {
  money: { icon: Euro, tables: ['history', 'payments', 'vouchers', 'drink', 'tournament_costs'] },
  keys: { icon: KeyRound, tables: ['items', 'item_history'] },
  members: { icon: Users, tables: ['group_user_mapping', 'user', 'event_group', 'trial_invites'] },
  rights: {
    icon: KeyRound,
    tables: ['group_permissions', 'group_features', 'permissions', 'features', 'user_direct_grants'],
  },
  events: {
    icon: CalendarDays,
    tables: [
      'events',
      'event_series',
      'event_attendance_user_mapping',
      'event_comments',
      'event_bring_items',
      'event_bring_pledges',
    ],
  },
  games: { icon: Swords, tables: ['match', 'sets'] },
  other: { icon: History, tables: [] },
};

const areaOf = (table: string) =>
  (Object.keys(AREAS) as Area[]).find((a) => AREAS[a].tables.includes(table)) ?? 'other';

const TONE = { INSERT: 'success', UPDATE: 'neutral', DELETE: 'error' } as const;

const formatValue = (value: unknown, names: Record<string, string> = {}) => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') return JSON.stringify(value);
  return names[String(value)] ?? String(value);
};

const namesOf = (x: AuditEntry) => (x.names ?? {}) as Record<string, string>;

/** What the change is about besides the person: the row's own title or name, else its group, event, drink or item. */
const contextOf = (x: AuditEntry) => {
  const data = (x.new_data ?? x.old_data ?? {}) as Record<string, unknown>;
  const own = x.table_name === 'user' ? null : (data.title ?? data.name);
  if (typeof own === 'string' && own) return own;
  const names = namesOf(x);
  for (const key of ['group', 'event', 'event_id', 'drink', 'key', 'challenge', 'series_id']) {
    const name = data[key] != null ? names[String(data[key])] : undefined;
    if (name) return name;
  }
  return null;
};

type Person = { id: string; name: string };

const AuditLogScreen = () => {
  const { t, i18n } = useTranslation();
  const { user } = useGrants();
  const [view, setView] = useState<'important' | 'all'>('important');
  const [person, setPerson] = useState<Person>();
  const [personRole, setPersonRole] = useState<'subject' | 'actor'>('subject');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<AuditEntry>();
  const [today] = useState(() => new Date());
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const query = useInfiniteAuditLog({ importantOnly: !person && view === 'important', person: person?.id, personRole });
  const { data, isLoading, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = query;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage();
    });
    const node = loadMoreRef.current;
    if (node) observer.observe(node);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const actorName = (x: AuditEntry) =>
    x.actor_id === 'system' ? t('admin.audit.system') : (x.actor_name ?? t('admin.audit.unknown'));
  const what = (x: AuditEntry) =>
    t(`admin.audit.tables.${x.table_name}`, { defaultValue: t('admin.audit.tables.fallback') });
  const sentence = (x: AuditEntry) => t(`admin.audit.op.${x.op}`, { actor: actorName(x), what: what(x) });

  const entries = useMemo(() => {
    const all = data?.pages.flatMap((p) => p.data) ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return all;
    return all.filter((x) =>
      [
        actorName(x),
        x.subject_name ?? '',
        contextOf(x) ?? '',
        what(x),
        t(`admin.audit.areas.${areaOf(x.table_name)}`),
      ].some((s) => s.toLowerCase().includes(term))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, search, i18n.resolvedLanguage]);

  const days = useMemo(
    () => Array.from(groupBy(entries, (x: AuditEntry) => format(new Date(x.at), 'yyyy-MM-dd'))),
    [entries]
  );

  const dayLabel = (key: string) => {
    const date = new Date(`${key}T12:00:00`);
    const diff = differenceInCalendarDays(date, today);
    if (diff === 0 || diff === -1)
      return new Intl.RelativeTimeFormat(i18n.resolvedLanguage, { numeric: 'auto' }).format(diff, 'day');
    return new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: 'long', day: 'numeric', month: 'long' }).format(
      date
    );
  };

  const filterBy = (p: Person) => {
    setPerson(p);
    setPersonRole('subject');
    setSearch('');
    setOpen(undefined);
  };

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('admin.audit.title')}
        primaryAction="back"
        navigateBackPath="/admin"
        user={user}
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">
            {person ? (
              <>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1 text-sm font-medium text-primary">
                    <span className="truncate">{person.name}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('admin.audit.removeFilter')}
                      onClick={() => setPerson(undefined)}
                    >
                      <X />
                    </Button>
                  </span>
                </div>
                <SegmentedControl
                  ariaLabel={t('admin.audit.direction')}
                  value={personRole}
                  onChange={setPersonRole}
                  options={[
                    { value: 'subject', label: t('admin.audit.concernsPerson', { name: person.name }) },
                    { value: 'actor', label: t('admin.audit.byPerson', { name: person.name }) },
                  ]}
                />
              </>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">{t('admin.audit.summary')}</p>
                <SegmentedControl
                  ariaLabel={t('admin.audit.view')}
                  value={view}
                  onChange={setView}
                  options={[
                    { value: 'important', label: t('admin.audit.important') },
                    { value: 'all', label: t('admin.audit.all') },
                  ]}
                />
              </>
            )}
            <label className="relative block">
              <span className="sr-only">{t('admin.audit.search')}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-10 pl-9"
                placeholder={t('admin.audit.search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>

            {isLoading && <ListSkeleton rows={6} />}

            {!isLoading && isError && (
              <ListError
                title={t('admin.audit.loadError')}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetch()}
              />
            )}

            {!isLoading && !isError && entries.length === 0 && (
              <Empty className="mt-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <History />
                  </EmptyMedia>
                  <EmptyTitle>{search ? t('admin.audit.noMatch') : t('admin.audit.empty')}</EmptyTitle>
                  <EmptyDescription>
                    {search ? t('admin.audit.noMatchDescription') : t('admin.audit.emptyDescription')}
                  </EmptyDescription>
                </EmptyHeader>
                {search && (
                  <Button variant="outline" onClick={() => setSearch('')}>
                    {t('admin.audit.clearSearch')}
                  </Button>
                )}
              </Empty>
            )}

            {days.map(([key, rows]) => (
              <section key={key} className="flex flex-col gap-2">
                <ListSectionHeader
                  title={dayLabel(key)}
                  count={rows.length}
                  className="px-0 pt-1 first-letter:uppercase"
                />
                {rows.map((x) => {
                  const area = areaOf(x.table_name);
                  const Icon = AREAS[area].icon;
                  return (
                    <Item
                      key={x.id}
                      variant="outline"
                      render={<button type="button" />}
                      onClick={() => setOpen(x)}
                      className={cn(
                        'cursor-pointer py-2 text-left',
                        sideBar(TONE[x.op as keyof typeof TONE] ?? 'neutral')
                      )}
                    >
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <Icon className="size-4" />
                      </div>
                      <ItemContent>
                        <ItemTitle className="line-clamp-2">{sentence(x)}</ItemTitle>
                        <ItemDescription className="truncate">
                          {[
                            format(new Date(x.at), 'HH:mm'),
                            contextOf(x) ?? t(`admin.audit.areas.${area}`),
                            x.subject_name && t('admin.audit.concerns', { name: x.subject_name }),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </ItemDescription>
                      </ItemContent>
                    </Item>
                  );
                })}
              </section>
            ))}

            <div ref={loadMoreRef} className="flex justify-center py-2">
              {isFetchingNextPage && <Spinner />}
            </div>
            {!hasNextPage && entries.length > 0 && (
              <p className="text-center text-xs text-muted-foreground">{t('admin.audit.retention')}</p>
            )}
          </div>
        </PullToRefresh>
      </main>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(undefined)}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-xl pb-safe-bottom">
          {open && (
            <AuditDetail
              entry={open}
              title={sentence(open)}
              context={contextOf(open)}
              actor={actorName(open)}
              onPerson={filterBy}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

const AuditDetail = ({
  entry,
  title,
  context,
  actor,
  onPerson,
}: {
  entry: AuditEntry;
  title: string;
  context: string | null;
  actor: string;
  onPerson: (p: Person) => void;
}) => {
  const { t, i18n } = useTranslation();
  const oldData = (entry.old_data ?? {}) as Record<string, unknown>;
  const newData = (entry.new_data ?? {}) as Record<string, unknown>;
  const names = namesOf(entry);
  const fields =
    entry.op === 'UPDATE'
      ? entry.changed_cols
      : Object.keys(entry.op === 'DELETE' ? oldData : newData).filter(
          (k) => formatValue((entry.op === 'DELETE' ? oldData : newData)[k]) !== null
        );

  const personRow = (label: string, id: string | null, name: string | null) => (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {id && name ? (
        <Button variant="link" className="h-auto min-w-0 p-0" onClick={() => onPerson({ id, name })}>
          <span className="truncate">{name}</span>
        </Button>
      ) : (
        <span className="font-medium">{name ?? '–'}</span>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <SheetHeader className="px-0">
        <div className="flex flex-col">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            {new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'full', timeStyle: 'short' }).format(
              new Date(entry.at)
            )}
          </SheetDescription>
        </div>
      </SheetHeader>

      <div className="divide-y rounded-xl border">
        {personRow(t('admin.audit.changedBy'), entry.actor_id === 'system' ? null : entry.actor_id, actor)}
        {entry.subject_id && personRow(t('admin.audit.concernsLabel'), entry.subject_id, entry.subject_name)}
        <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
          <span className="text-muted-foreground">{t('admin.audit.area')}</span>
          <span className="font-medium">{t(`admin.audit.areas.${areaOf(entry.table_name)}`)}</span>
        </div>
        {context && (
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
            <span className="shrink-0 text-muted-foreground">{t('admin.audit.about')}</span>
            <span className="min-w-0 truncate font-medium">{context}</span>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="text-sm font-semibold">
          {entry.op === 'INSERT'
            ? t('admin.audit.created')
            : entry.op === 'DELETE'
              ? t('admin.audit.deleted')
              : t('admin.audit.changes')}
        </div>
        <div className="divide-y rounded-xl border">
          {fields.map((key) => {
            const before = formatValue(oldData[key], names);
            const after = formatValue(newData[key], names);
            const label = t(`admin.audit.fields.${key}`, { defaultValue: '' });
            return (
              <div key={key} className="flex min-w-0 flex-col gap-0.5 px-3 py-2">
                {label ? (
                  <span className="text-xs text-muted-foreground">{label}</span>
                ) : (
                  <code className="text-xs text-muted-foreground">{key}</code>
                )}
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                  {entry.op === 'UPDATE' ? (
                    <>
                      <span className="break-all text-muted-foreground line-through">
                        {before ?? t('admin.audit.emptyValue')}
                      </span>
                      <ArrowRight className="size-3.5 shrink-0" />
                      <span className="break-all font-medium">{after ?? t('admin.audit.emptyValue')}</span>
                    </>
                  ) : (
                    <span className="break-all">{entry.op === 'DELETE' ? before : after}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <code className="text-xs text-muted-foreground">
          {entry.table_name} · {entry.op.toLowerCase()} · #{entry.id}
        </code>
      </div>
    </div>
  );
};

export default AuditLogScreen;
