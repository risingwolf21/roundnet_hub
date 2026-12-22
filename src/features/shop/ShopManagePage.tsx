import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl, sideBar } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ShopItem } from '@/repository/ShopRepository';
import { useShopGroups, useShopItems, useShopOrders, useShopRounds } from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { Archive, ChevronRight, ClipboardList, Lock, Package, Plus, Receipt } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ShopItemDialog } from './dialogs/ShopItemDialog';
import { ShopRoundDialog } from './dialogs/ShopRoundDialog';
import { ItemPhoto, OrderRow, RoundBadge, totalStock, useDeadline, useItemPrice } from './ShopParts';
import { roundState } from './shopForm';

type Tab = 'unpaid' | 'toHandOut' | 'done' | 'items';

const StockRow = ({ item, onClick }: { item: ShopItem; onClick: () => void }) => {
  const { t } = useTranslation();
  const itemPrice = useItemPrice();
  const stock = totalStock(item);
  const empty = item.variants.filter((v) => v.stock === 0).length;
  return (
    <Item
      variant="outline"
      className={cn(
        'cursor-pointer',
        sideBar(item.archived_at ? 'neutral' : stock === 0 ? 'error' : empty > 0 ? 'warning' : 'neutral')
      )}
      onClick={onClick}
    >
      <ItemMedia>
        <ItemPhoto item={item} className="size-12 rounded-md" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="w-full">
          <span className="truncate">{item.name}</span>
        </ItemTitle>
        <ItemDescription>
          {itemPrice(item)} · {t('shop.manage.inStock', { count: stock })}
        </ItemDescription>
      </ItemContent>
      {!item.archived_at && empty > 0 && item.variants.length > 1 && stock > 0 && (
        <ItemActions>
          <Badge variant="warning">{t('shop.manage.emptyVariants', { count: empty })}</Badge>
        </ItemActions>
      )}
      {!item.archived_at && stock === 0 && (
        <ItemActions>
          <Badge variant="error">{t('shop.soldOut')}</Badge>
        </ItemActions>
      )}
    </Item>
  );
};

/** /shop/manage: orders that need payment or handing out, and the items with their stock. */
const ShopManagePage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const dialogs = useDialogs();
  const groups = useShopGroups();
  const items = useShopItems();
  const orders = useShopOrders();
  const rounds = useShopRounds();
  const deadline = useDeadline();
  const [tab, setTab] = useState<Tab>('unpaid');

  const managed = (groups.data ?? []).filter((g) => g.can_manage);
  const managedIds = managed.map((g) => g.group);
  const groupOrders = (orders.data ?? []).filter((x) => managedIds.includes(x.group));
  const active = groupOrders.filter((x) => !x.cancelled_at);
  const unpaid = active.filter((x) => !x.paid_at);
  // Pieces of a group order can only be handed out once the goods are in.
  const arrivedRounds = new Set((rounds.data ?? []).filter((r) => r.arrived_at).map((r) => r.id));
  const toHandOut = active.filter((x) => !x.handed_out_at && (!x.round || arrivedRounds.has(x.round)));
  const activeRounds = (rounds.data ?? []).filter((r) => managedIds.includes(r.group) && roundState(r) !== 'arrived');
  const done = groupOrders.filter((x) => x.cancelled_at || (x.paid_at && x.handed_out_at));
  const groupItems = (items.data ?? []).filter((x) => managedIds.includes(x.group) && !x.round);
  const current = groupItems.filter((x) => !x.archived_at);
  const archived = groupItems.filter((x) => x.archived_at);

  const isLoading = groups.isLoading || items.isLoading || orders.isLoading || rounds.isLoading;
  const error = groups.error ?? items.error ?? orders.error ?? rounds.error;

  const openItem = (item?: ShopItem) => dialogs.open(ShopItemDialog, { item, groups: managed });

  if (!isLoading && !error && managed.length === 0) {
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
  }

  const orderList = tab === 'unpaid' ? unpaid : tab === 'toHandOut' ? toHandOut : done;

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
            await Promise.all([groups.refetch(), items.refetch(), orders.refetch(), rounds.refetch()]);
          }}
        >
          <div
            className="mx-auto flex max-w-3xl flex-col gap-2 p-3"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            {!isLoading && !error && (
              <section className="mb-2 flex flex-col gap-2">
                <ListSectionHeader
                  icon={<ClipboardList />}
                  title={t('shop.round.sectionTitle')}
                  count={activeRounds.length}
                />
                {activeRounds.map((round) => (
                  <Item
                    key={round.id}
                    variant="outline"
                    className="cursor-pointer"
                    onClick={() => navigate(`/shop/manage/rounds/${round.id}`)}
                  >
                    <ItemContent>
                      <ItemTitle className="w-full">
                        <span className="truncate">{round.name}</span>
                      </ItemTitle>
                      <ItemDescription>{t('shop.round.deadline', { date: deadline(round.closes_at) })}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <RoundBadge round={round} />
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </ItemActions>
                  </Item>
                ))}
                <Button
                  variant="outline"
                  className="self-start"
                  onClick={async () => {
                    const id = await dialogs.open(ShopRoundDialog, { groups: managed });
                    if (id) navigate(`/shop/manage/rounds/${id}`);
                  }}
                >
                  <Plus />
                  {t('shop.rounds.createTitle')}
                </Button>
              </section>
            )}
            <SegmentedControl
              ariaLabel={t('shop.manage.title')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'unpaid', label: t('shop.manage.tabUnpaid'), count: unpaid.length },
                { value: 'toHandOut', label: t('shop.manage.tabToHandOut'), count: toHandOut.length },
                { value: 'done', label: t('shop.manage.tabDone') },
                { value: 'items', label: t('shop.manage.tabItems'), count: current.length },
              ]}
            />

            {isLoading && <ListSkeleton rows={4} />}
            {!isLoading && error && (
              <ListError
                title={t('shop.loadError')}
                description={error.message}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => orders.refetch()}
              />
            )}

            {!isLoading &&
              !error &&
              tab !== 'items' &&
              (orderList.length === 0 ? (
                <Empty className="mt-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Receipt />
                    </EmptyMedia>
                    <EmptyTitle>{t(`shop.manage.empty.${tab}`)}</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              ) : (
                orderList.map((order) => (
                  <OrderRow
                    key={order.id}
                    order={order}
                    showBuyer
                    onClick={() => navigate(`/shop/orders/${order.id}`)}
                  />
                ))
              ))}

            {!isLoading && !error && tab === 'items' && (
              <>
                {current.length === 0 && (
                  <Empty className="mt-8">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Package />
                      </EmptyMedia>
                      <EmptyTitle>{t('shop.manage.noItems')}</EmptyTitle>
                      <EmptyDescription>{t('shop.manage.noItemsDescription')}</EmptyDescription>
                    </EmptyHeader>
                    <Button onClick={() => openItem()}>
                      <Plus />
                      {t('shop.manage.addItem')}
                    </Button>
                  </Empty>
                )}
                {current.map((item) => (
                  <StockRow key={item.id} item={item} onClick={() => openItem(item)} />
                ))}
                {archived.length > 0 && (
                  <section className="mt-2 flex flex-col gap-2">
                    <ListSectionHeader icon={<Archive />} title={t('shop.manage.archived')} count={archived.length} />
                    {archived.map((item) => (
                      <StockRow key={item.id} item={item} onClick={() => openItem(item)} />
                    ))}
                  </section>
                )}
              </>
            )}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default withProfiler(ShopManagePage);
