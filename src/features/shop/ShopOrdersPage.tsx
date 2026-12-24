import { ListError, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useGrants } from '@/features/auth/GrantsContext';
import { isOrderOpen, useShopOrders } from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { Receipt } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { OrderRow } from './OrderRow';

/** /shop/orders: the member's own orders, open and done. */
const ShopOrdersPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const { data = [], isLoading, error, refetch } = useShopOrders();
  const [tab, setTab] = useState<'open' | 'done'>('open');

  // Managers also get the orders of others here; this page is about one's own.
  const mine = data.filter((order) => order.user === user.id);
  const open = mine.filter(isOrderOpen);
  const list = tab === 'open' ? open : mine.filter((order) => !isOrderOpen(order));

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('shop.myOrders.title')}
        primaryAction="back"
        navigateBackPath="/shop"
        user={user}
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh
          onRefresh={async () => {
            await refetch();
          }}
        >
          <div
            className="mx-auto flex max-w-3xl flex-col gap-2 p-3"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            <SegmentedControl
              ariaLabel={t('shop.myOrders.title')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'open', label: t('shop.myOrders.tabOpen'), count: open.length },
                { value: 'done', label: t('shop.myOrders.tabDone') },
              ]}
            />
            {isLoading && <ListSkeleton rows={3} />}
            {!isLoading && error && (
              <ListError
                title={t('shop.loadError')}
                description={error.message}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetch()}
              />
            )}
            {!isLoading && !error && list.length === 0 && (
              <Empty className="mt-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Receipt />
                  </EmptyMedia>
                  <EmptyTitle>
                    {tab === 'open' ? t('shop.myOrders.emptyOpen') : t('shop.myOrders.emptyDone')}
                  </EmptyTitle>
                  <EmptyDescription>{t('shop.myOrders.emptyDescription')}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
            {!isLoading &&
              !error &&
              list.map((order) => (
                <OrderRow key={order.id} order={order} onClick={() => navigate(`/shop/orders/${order.id}`)} />
              ))}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default withProfiler(ShopOrdersPage);
