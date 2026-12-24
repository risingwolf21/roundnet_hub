import { ListError, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { ShopItem, ShopOrder, ShopRound } from '@/repository/ShopRepository';
import { useShopGroups, useShopItems, useShopOrders, useShopRounds } from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { Lock, Plus, Receipt } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ShopItemDialog } from './dialogs/ShopItemDialog';
import { RoundsSection } from './manage/RoundsSection';
import { StockItems } from './manage/StockItems';
import { OrderRow } from './OrderRow';
import { roundState } from './shopForm';

type OrderTab = 'unpaid' | 'toHandOut' | 'done';

/** /shop/manage: the running group orders, orders that need payment or handing out, and the items with their stock. */
const ShopManagePage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const groupsQuery = useShopGroups();
  const itemsQuery = useShopItems();
  const ordersQuery = useShopOrders();
  const roundsQuery = useShopRounds();
  const queries = [groupsQuery, itemsQuery, ordersQuery, roundsQuery];
  const isLoading = queries.some((query) => query.isLoading);
  const error = queries.find((query) => query.error)?.error;
  const [tab, setTab] = useState<OrderTab | 'items'>('unpaid');

  const groups = (groupsQuery.data ?? []).filter((group) => group.can_manage);
  const isManaged = ({ group }: { group: string }) => groups.some((managed) => managed.group === group);
  const rounds = (roundsQuery.data ?? []).filter(isManaged);
  const orders = sortIntoTabs((ordersQuery.data ?? []).filter(isManaged), rounds);
  const stockItems = (itemsQuery.data ?? []).filter((item) => isManaged(item) && !item.round);

  const openItem = (item?: ShopItem) => dialogs.open(ShopItemDialog, { item, groups });

  if (!isLoading && !error && groups.length === 0) return <NoRights />;

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('shop.manage.title')}
        primaryAction="back"
        navigateBackPath="/shop"
        user={user}
        actions={
          <Button variant="ghost" size="icon-lg" aria-label={t('shop.manage.addItem')} onClick={() => openItem()}>
            <Plus />
          </Button>
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh
          onRefresh={async () => {
            await Promise.all(queries.map((query) => query.refetch()));
          }}
        >
          <div
            className="mx-auto flex max-w-3xl flex-col gap-2 p-3"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            {!isLoading && !error && (
              <RoundsSection rounds={rounds.filter((round) => roundState(round) !== 'arrived')} groups={groups} />
            )}
            <SegmentedControl
              ariaLabel={t('shop.manage.title')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'unpaid', label: t('shop.manage.tabUnpaid'), count: orders.unpaid.length },
                { value: 'toHandOut', label: t('shop.manage.tabToHandOut'), count: orders.toHandOut.length },
                { value: 'done', label: t('shop.manage.tabDone') },
                {
                  value: 'items',
                  label: t('shop.manage.tabItems'),
                  count: stockItems.filter((item) => !item.archived_at).length,
                },
              ]}
            />
            {isLoading && <ListSkeleton rows={4} />}
            {!isLoading && error && (
              <ListError
                title={t('shop.loadError')}
                description={error.message}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => ordersQuery.refetch()}
              />
            )}
            {!isLoading && !error && tab === 'items' && <StockItems items={stockItems} onOpen={openItem} />}
            {!isLoading && !error && tab !== 'items' && <OrderList orders={orders[tab]} tab={tab} />}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

/** An order that is neither paid nor handed out is in both of the first two tabs. */
const sortIntoTabs = (orders: ShopOrder[], rounds: ShopRound[]): Record<OrderTab, ShopOrder[]> => {
  const activeOrders = orders.filter((order) => !order.cancelled_at);
  // Pieces of a group order can only be handed out once the goods are in.
  const isInStock = (order: ShopOrder) =>
    !order.round || rounds.some((round) => round.id === order.round && round.arrived_at);

  return {
    unpaid: activeOrders.filter((order) => !order.paid_at),
    toHandOut: activeOrders.filter((order) => !order.handed_out_at && isInStock(order)),
    done: orders.filter((order) => order.cancelled_at || (order.paid_at && order.handed_out_at)),
  };
};

const OrderList = ({ orders, tab }: { orders: ShopOrder[]; tab: OrderTab }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (orders.length === 0) {
    return (
      <Empty className="mt-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Receipt />
          </EmptyMedia>
          <EmptyTitle>{t(`shop.manage.empty.${tab}`)}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }
  return orders.map((order) => (
    <OrderRow key={order.id} order={order} showBuyer onClick={() => navigate(`/shop/orders/${order.id}`)} />
  ));
};

const NoRights = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('shop.manage.title')}
        primaryAction="back"
        navigateBackPath="/shop"
        user={user}
      />
      <Empty className="mt-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Lock />
          </EmptyMedia>
          <EmptyTitle>{t('shop.manage.noRights')}</EmptyTitle>
          <EmptyDescription>{t('shop.manage.noRightsDescription')}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
};

export default withProfiler(ShopManagePage);
