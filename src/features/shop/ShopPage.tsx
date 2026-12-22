import { ListError, ListSectionHeader, ListSkeleton, sideBar } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ShopGroup, ShopItem, ShopOrder, ShopRound } from '@/repository/ShopRepository';
import { isOrderOpen, useShopGroups, useShopItems, useShopOrders, useShopRounds } from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { ChevronRight, ClipboardList, Receipt, Settings2, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { roundState } from './shopForm';
import { ItemPhoto, totalStock, useDeadline, useItemPrice } from './ShopParts';

/** /shop: the way to one's own orders, the open group orders and the items of every shop the member sees. */
const ShopPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const groupsQuery = useShopGroups();
  const itemsQuery = useShopItems();
  const { data: orders = [] } = useShopOrders();
  const { data: rounds = [] } = useShopRounds();
  const isLoading = itemsQuery.isLoading || groupsQuery.isLoading;
  const error = itemsQuery.error ?? groupsQuery.error;

  const groups = groupsQuery.data ?? [];
  const canManage = groups.some((group) => group.can_manage);
  const stockItems = (itemsQuery.data ?? []).filter((item) => !item.archived_at && !item.round);
  const myOrders = orders.filter((order) => order.user === user.id);
  // They come with the latest deadline first; here the next one to close is on top.
  const openRounds = rounds.filter((round) => roundState(round) === 'open').reverse();

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('shop.title')}
        user={user}
        actions={
          canManage && (
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={t('shop.manage.title')}
              onClick={() => navigate('/shop/manage')}
            >
              <Settings2 />
            </Button>
          )
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh
          onRefresh={async () => {
            await Promise.all([itemsQuery.refetch(), groupsQuery.refetch()]);
          }}
        >
          <div
            className="mx-auto flex max-w-5xl flex-col gap-3 p-3"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            <MyOrdersLink openOrders={myOrders.filter(isOrderOpen).length} />
            {openRounds.length > 0 && <OpenRounds rounds={openRounds} myOrders={myOrders} />}
            {isLoading && <ListSkeleton rows={3} />}
            {!isLoading && error && (
              <ListError
                title={t('shop.loadError')}
                description={error.message}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => itemsQuery.refetch()}
              />
            )}
            {!isLoading && !error && stockItems.length > 0 && <ItemsByShop items={stockItems} groups={groups} />}
            {!isLoading && !error && stockItems.length === 0 && openRounds.length === 0 && (
              <Empty className="mt-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShoppingBag />
                  </EmptyMedia>
                  <EmptyTitle>{t('shop.empty')}</EmptyTitle>
                  <EmptyDescription>{canManage ? t('shop.emptyManager') : t('shop.emptyDescription')}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

const MyOrdersLink = ({ openOrders }: { openOrders: number }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Item variant="outline" className="cursor-pointer" onClick={() => navigate('/shop/orders')}>
      <ItemMedia variant="icon">
        <Receipt />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{t('shop.myOrders.title')}</ItemTitle>
        <ItemDescription>{t('shop.myOrders.open', { count: openOrders })}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <ChevronRight className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  );
};

/** The group orders that take orders; green once the member has ordered. */
const OpenRounds = ({ rounds, myOrders }: { rounds: ShopRound[]; myOrders: ShopOrder[] }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const deadline = useDeadline();

  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader icon={<ClipboardList />} title={t('shop.round.sectionTitle')} count={rounds.length} />
      {rounds.map((round) => {
        const hasOrdered = myOrders.some((order) => order.round === round.id && !order.cancelled_at);
        return (
          <Item
            key={round.id}
            variant="outline"
            className={cn('cursor-pointer', sideBar(hasOrdered ? 'success' : 'info'))}
            onClick={() => navigate(`/shop/rounds/${round.id}`)}
          >
            <ItemContent>
              <ItemTitle className="w-full">
                <span className="truncate">{round.name}</span>
              </ItemTitle>
              <ItemDescription>{t('shop.round.deadline', { date: deadline(round.closes_at) })}</ItemDescription>
            </ItemContent>
            <ItemActions>
              {hasOrdered && <Badge variant="success">{t('shop.round.ordered')}</Badge>}
              <ChevronRight className="size-4 text-muted-foreground" />
            </ItemActions>
          </Item>
        );
      })}
    </section>
  );
};

/** The items; under one heading per shop when the member sees several shops. */
const ItemsByShop = ({ items, groups }: { items: ShopItem[]; groups: ShopGroup[] }) => {
  if (groups.length <= 1) return <ItemGrid items={items} />;
  return groups
    .map((group) => ({ group, groupItems: items.filter((item) => item.group === group.group) }))
    .filter(({ groupItems }) => groupItems.length > 0)
    .map(({ group, groupItems }) => (
      <section key={group.group} className="flex flex-col gap-2">
        <ListSectionHeader title={group.name} count={groupItems.length} />
        <ItemGrid items={groupItems} />
      </section>
    ));
};

const ItemGrid = ({ items }: { items: ShopItem[] }) => (
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
    {items.map((item) => (
      <ItemCard key={item.id} item={item} />
    ))}
  </div>
);

const ItemCard = ({ item }: { item: ShopItem }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const itemPrice = useItemPrice();
  const soldOut = totalStock(item) === 0;
  return (
    <button
      type="button"
      onClick={() => navigate(`/shop/items/${item.id}`)}
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card text-left active:bg-muted/60"
    >
      <ItemPhoto item={item} className={cn('aspect-square w-full', soldOut && 'opacity-50')} />
      <span className="flex min-w-0 flex-col gap-0.5 p-2.5">
        <span className="line-clamp-2 text-sm font-medium">{item.name}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          {itemPrice(item)}
          {soldOut && <Badge variant="secondary">{t('shop.soldOut')}</Badge>}
        </span>
      </span>
    </button>
  );
};

export default withProfiler(ShopPage);
