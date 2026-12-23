import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import type { AuditEntry } from '@/repository/AdminUsersRepository';
import { useInfiniteAuditLog } from '@/tanstack/admin';
import { differenceInCalendarDays, format } from 'date-fns';
import { History, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { groupBy } from '../../utils';
import { useGrants } from '../auth/GrantsContext';
import { AuditDetail, type Person } from './audit/AuditDetail';
import { AuditEntryRow } from './audit/AuditEntryRow';
import { useAuditTexts } from './audit/auditTexts';

/**
 * The log of every change, by day. Shows the important or all changes, or, after a tap on a person in the
 * details, only those that person made or that concern them.
 */
const AuditLogScreen = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const [view, setView] = useState<'important' | 'all'>('important');
  const [person, setPerson] = useState<Person>();
  const [personRole, setPersonRole] = useState<'subject' | 'actor'>('subject');
  const [search, setSearch] = useState('');
  const [openEntry, setOpenEntry] = useState<AuditEntry>();
  const { matches } = useAuditTexts();

  const { data, isLoading, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteAuditLog({
    importantOnly: !person && view === 'important',
    person: person?.id,
    personRole,
  });
  const loadMoreRef = useLoadMore(hasNextPage && !isFetchingNextPage, fetchNextPage);

  const loaded = data?.pages.flatMap((page) => page.data) ?? [];
  const term = search.trim().toLowerCase();
  const entries = term ? loaded.filter((entry) => matches(entry, term)) : loaded;
  const days = [...groupBy(entries, (entry: AuditEntry) => format(new Date(entry.at), 'yyyy-MM-dd'))];

  const filterBy = (chosen: Person) => {
    setPerson(chosen);
    setPersonRole('subject');
    setSearch('');
    setOpenEntry(undefined);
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
                <PersonChip person={person} onRemove={() => setPerson(undefined)} />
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
            <SearchField value={search} onChange={setSearch} />

            {isLoading && <ListSkeleton rows={6} />}
            {!isLoading && isError && (
              <ListError
                title={t('admin.audit.loadError')}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetch()}
              />
            )}
            {!isLoading && !isError && entries.length === 0 && (
              <NoEntries searching={search !== ''} onClearSearch={() => setSearch('')} />
            )}

            {days.map(([day, dayEntries]) => (
              <DaySection key={day} day={day} entries={dayEntries} onOpen={setOpenEntry} />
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

      <Sheet open={!!openEntry} onOpenChange={(isOpen) => !isOpen && setOpenEntry(undefined)}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-xl pb-safe-bottom">
          {openEntry && <AuditDetail entry={openEntry} onPerson={filterBy} />}
        </SheetContent>
      </Sheet>
    </div>
  );
};

/** Loads the next page when the element with the returned ref scrolls into view. */
const useLoadMore = (canLoadMore: boolean, loadMore: () => void) => {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && canLoadMore) loadMore();
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [canLoadMore, loadMore]);
  return ref;
};

const PersonChip = ({ person, onRemove }: { person: Person; onRemove: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1 text-sm font-medium text-primary">
        <span className="truncate">{person.name}</span>
        <Button variant="ghost" size="icon-sm" aria-label={t('admin.audit.removeFilter')} onClick={onRemove}>
          <X />
        </Button>
      </span>
    </div>
  );
};

const SearchField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => {
  const { t } = useTranslation();
  return (
    <label className="relative block">
      <span className="sr-only">{t('admin.audit.search')}</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        className="h-10 pl-9"
        placeholder={t('admin.audit.search')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
};

const NoEntries = ({ searching, onClearSearch }: { searching: boolean; onClearSearch: () => void }) => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <History />
        </EmptyMedia>
        <EmptyTitle>{searching ? t('admin.audit.noMatch') : t('admin.audit.empty')}</EmptyTitle>
        <EmptyDescription>
          {searching ? t('admin.audit.noMatchDescription') : t('admin.audit.emptyDescription')}
        </EmptyDescription>
      </EmptyHeader>
      {searching && (
        <Button variant="outline" onClick={onClearSearch}>
          {t('admin.audit.clearSearch')}
        </Button>
      )}
    </Empty>
  );
};

const DaySection = ({
  day,
  entries,
  onOpen,
}: {
  /** "2026-12-22" */
  day: string;
  entries: AuditEntry[];
  onOpen: (entry: AuditEntry) => void;
}) => {
  const { i18n } = useTranslation();
  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader
        title={dayTitle(day, i18n.resolvedLanguage)}
        count={entries.length}
        className="px-0 pt-1 first-letter:uppercase"
      />
      {entries.map((entry) => (
        <AuditEntryRow key={entry.id} entry={entry} onClick={() => onOpen(entry)} />
      ))}
    </section>
  );
};

/** "today", "yesterday", else the date. */
const dayTitle = (day: string, language: string | undefined) => {
  const date = new Date(`${day}T12:00:00`);
  const daysFromToday = differenceInCalendarDays(date, new Date());
  if (daysFromToday === 0 || daysFromToday === -1) {
    return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(daysFromToday, 'day');
  }
  return new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
};

export default AuditLogScreen;
