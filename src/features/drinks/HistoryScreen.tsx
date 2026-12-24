import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { userErrorMessage } from '@/lib/userError';
import type { HistoryWithPayment } from '@/repository/DrinkRepository';
import { useUpdateHistoryEntryMutation } from '@/tanstack/drinks';
import { captureException } from '@sentry/react';
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ReceiptText, Wallet } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { groupBy } from '../../utils';
import EditHistoryEntryDialog from './dialog/EditHistoryEntryDialog';
import { entryState } from './history/entryState';
import { HistoryDay } from './history/HistoryDay';

type HistoryQuery = UseInfiniteQueryResult<InfiniteData<{ data: HistoryWithPayment[]; nextPage?: number }>>;

/** The user's booked drinks by day, newest first; more are loaded when scrolling to the end. */
export const HistoryScreen = ({
  user,
  data: history,
  isLoading,
  isError,
  refetch,
  hasNextPage,
  fetchNextPage,
  isFetchingNextPage,
}: HistoryQuery & { user: User }) => {
  const { t } = useTranslation();
  const [today] = useState(() => new Date());
  const editEntry = useEditEntry(user);

  // Entries of a deleted drink have no name to show.
  const entries = useMemo(
    () => (history?.pages.flatMap((page) => page.data) ?? []).filter((entry) => entry.drink),
    [history]
  );
  const days = useMemo(
    () => [...groupBy(entries, (entry) => format(new Date(entry.created_at ?? ''), 'yyyy-MM-dd'))],
    [entries]
  );
  const hasUnpaid = entries.some((entry) => entryState(entry) === 'open');

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('drinks.history.title')} user={user} />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">
            {isLoading && <ListSkeleton rows={6} />}
            {!isLoading && isError && (
              <ListError
                title={t('drinks.history.loadError')}
                description={t('drinks.history.loadErrorDescription')}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetch()}
              />
            )}
            {!isLoading && !isError && entries.length === 0 && <NoDrinks />}
            {hasUnpaid && <UnpaidAlert />}
            {days.map(([day, dayEntries]) => (
              <HistoryDay key={day} day={day} today={today} entries={dayEntries} onEdit={editEntry} />
            ))}
            {isFetchingNextPage && (
              <div className="flex items-center justify-center gap-2 py-3 text-sm text-muted-foreground">
                <Spinner /> {t('drinks.loadMore')}
              </div>
            )}
            <ListEnd canLoadMore={hasNextPage && !isFetchingNextPage} onReached={fetchNextPage} />
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

/** Opens the edit dialog for an entry and saves what comes back. */
const useEditEntry = (user: User) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const updateEntry = useUpdateHistoryEntryMutation(user);
  return async (entry: HistoryWithPayment) => {
    const changed = await dialogs.open(EditHistoryEntryDialog, entry);
    if (!changed) return;
    updateEntry.mutate(changed, {
      onSuccess: () => toast.success(t('drinks.entryUpdated')),
      onError: (error) => {
        captureException(error);
        toast.error(userErrorMessage(error, 'errors.mutation'));
      },
    });
  };
};

/** An empty strip below the list that asks for the next page when it scrolls into view. */
const ListEnd = ({ canLoadMore, onReached }: { canLoadMore: boolean; onReached: () => void }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const strip = ref.current;
    if (!strip) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && canLoadMore) onReached();
    });
    observer.observe(strip);
    return () => observer.disconnect();
  }, [canLoadMore, onReached]);
  return <div ref={ref} className="h-10" />;
};

const NoDrinks = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ReceiptText />
        </EmptyMedia>
        <EmptyTitle>{t('drinks.history.empty')}</EmptyTitle>
        <EmptyDescription>{t('drinks.history.emptyDescription')}</EmptyDescription>
      </EmptyHeader>
      <Button variant="outline" onClick={() => navigate('/drinks/list')}>
        {t('drinks.history.goToDrinks')}
      </Button>
    </Empty>
  );
};

/** Reminds of unpaid drinks, for people who pay in the app. */
const UnpaidAlert = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Has perm="drinks.view.own-payments">
      <Alert variant="warning">
        <Wallet />
        <AlertTitle>{t('drinks.history.openTitle')}</AlertTitle>
        <AlertDescription>
          <div className="flex flex-col items-start gap-2">
            <span>{t('drinks.history.openDescription')}</span>
            <Button size="sm" onClick={() => navigate('/drinks/payments')}>
              {t('drinks.history.payNow')}
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </Has>
  );
};
