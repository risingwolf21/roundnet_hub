import { ListError, ListSectionHeader, ListSkeleton, sideBar } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ShopItem } from '@/repository/ShopRepository';
import { isOrderOpen, useShopGroups, useShopItems, useShopOrders, useShopRounds } from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { ChevronRight, ClipboardList, Receipt, Settings2, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ItemPhoto, totalStock, useDeadline, useItemPrice } from './ShopParts';
import { roundState } from './shopForm';

const ItemCard = ({ item, onClick }: { item: ShopItem; onClick: () => void }) => {
  const { t } = useTranslation();
  const itemPrice = useItemPrice();
  const soldOut = totalStock(item) === 0;
  return (
    <button
      type="button"
      onClick={onClick}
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

/** /shop: the items of every shop the member sees, and the way to their orders. */
const ShopPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const groups = useShopGroups();
  const items = useShopItems();
  const { data: orders = [] } = useShopOrders();
  const { data: rounds = [] } = useShopRounds();
  const deadline = useDeadline();

  const visible = (items.data ?? []).filter((x) => !x.archived_at && !x.round);
  const openRounds = rounds.filter((r) => roundState(r) === 'open').reverse();
  const openOrders = orders.filter((x) => x.user === user.id && isOrderOpen(x)).length;
  const manages = (groups.data ?? []).some((g) => g.can_manage);
  const multipleShops = (groups.data ?? []).length > 1;
  const isLoading = items.isLoading || groups.isLoading;
  const error = items.error ?? groups.error;

  const grid = (list: ShopItem[]) => (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {list.map((item) => (
        <ItemCard key={item.id} item={item} onClick={() => navigate(`/shop/items/${item.id}`)} />
      ))}
    </div>
  );

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('shop.title')}
        user={user}
        actions={
          manages && (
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
            await Promise.all([items.refetch(), groups.refetch()]);
          }}
        >
          <div
            className="mx-auto flex max-w-5xl flex-col gap-3 p-3"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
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

            {openRounds.length > 0 && (
              <section className="flex flex-col gap-2">
                <ListSectionHeader
                  icon={<ClipboardList />}
                  title={t('shop.round.sectionTitle')}
                  count={openRounds.length}
                />
                {openRounds.map((round) => {
                  const ordered = orders.some((o) => o.round === round.id && o.user === user.id && !o.cancelled_at);
                  return (
                    <Item
                      key={round.id}
                      variant="outline"
                      className={cn('cursor-pointer', sideBar(ordered ? 'success' : 'info'))}
                      onClick={() => navigate(`/shop/rounds/${round.id}`)}
                    >
                      <ItemContent>
                        <ItemTitle className="w-full">
                          <span className="truncate">{round.name}</span>
                        </ItemTitle>
                        <ItemDescription>
                          {t('shop.round.deadline', { date: deadline(round.closes_at) })}
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        {ordered && <Badge variant="success">{t('shop.round.ordered')}</Badge>}
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </ItemActions>
                    </Item>
                  );
                })}
              </section>
            )}

            {isLoading && <ListSkeleton rows={3} />}

            {!isLoading && error && (
              <ListError
                title={t('shop.loadError')}
                description={error.message}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => items.refetch()}
              />
            )}

            {!isLoading && !error && visible.length === 0 && openRounds.length === 0 && (
              <Empty className="mt-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShoppingBag />
                  </EmptyMedia>
                  <EmptyTitle>{t('shop.empty')}</EmptyTitle>
                  <EmptyDescription>{manages ? t('shop.emptyManager') : t('shop.emptyDescription')}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}

            {!isLoading &&
              !error &&
              visible.length > 0 &&
              (multipleShops
                ? (groups.data ?? []).map((group) => {
                    const list = visible.filter((x) => x.group === group.group);
                    return (
                      list.length > 0 && (
                        <section key={group.group} className="flex flex-col gap-2">
                          <ListSectionHeader title={group.name} count={list.length} />
                          {grid(list)}
                        </section>
                      )
                    );
                  })
                : grid(visible))}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default withProfiler(ShopPage);
