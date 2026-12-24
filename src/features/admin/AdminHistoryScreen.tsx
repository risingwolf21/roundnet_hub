import { format } from 'date-fns';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Item, ItemActions, ItemContent, ItemMedia } from '@/components/ui/item';
import { useInfiniteDrinkHistory } from '@/tanstack/admin';
import groupBy from 'lodash.groupby';
import { useGrants } from '../auth/GrantsContext';

const AdminHistoryScreen = () => {
  const { t } = useTranslation();
  const { data: history, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteDrinkHistory();
  const { user } = useGrants();
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    });

    const node = loadMoreRef.current;
    if (node) observer.observe(node);

    return () => {
      if (node) observer.unobserve(node);
    };
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('admin.history.title')}
        primaryAction="back"
        navigateBackPath="/admin"
        user={user}
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="mx-auto w-full max-w-3xl">
            {Object.entries(
              groupBy(history?.pages.flatMap((page) => page.data) ?? [], (page: FullHistory) =>
                format(page.created_at ?? '', 'dd MMMM yyyy')
              )
            ).map(([key, value]) => (
              <div key={key}>
                <div className="text-sm font-bold p-2">{key}</div>
                <div>
                  {value.map((entry) => (
                    <Item key={entry.id} className="border-b">
                      <ItemMedia className="mr-2">
                        <div>{entry.count}x</div>
                      </ItemMedia>
                      <ItemContent>
                        <div>
                          <div>{entry.drink.name}</div>
                          <div>{entry.user.name}</div>
                        </div>
                      </ItemContent>
                      <ItemActions>
                        <div className="font-bold">{(entry.drink?.price ?? 0) * (entry.count ?? 0)} €</div>
                      </ItemActions>
                    </Item>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default AdminHistoryScreen;
