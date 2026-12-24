import { DangerZone } from '@/components/DangerZone';
import { ListSectionHeader } from '@/components/list/ListParts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { ShopItem, ShopOrder, ShopRound } from '@/repository/ShopRepository';
import {
  useCancelShopOrder,
  useShopGroups,
  useShopItems,
  useShopOrders,
  useShopRounds,
  useSubmitRoundOrder,
} from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { Ban, ClipboardList, Clock, EyeOff, Plus, Send, Settings2, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { RoundItemDialog } from './dialogs/RoundItemDialog';
import { OrderRow } from './OrderRow';
import { cartFromOrder, resolveLine } from './round/cart';
import { CartSection } from './round/CartSection';
import { ShopDetailFrame } from './ShopDetailFrame';
import { roundState } from './shopForm';
import { BottomBar, ItemPhoto, RoundBadge, useDeadline, useItemPrice, useMoney } from './ShopParts';

/**
 * /shop/rounds/:roundId: a group order. Until the deadline members fill their cart and send it (RoundDetail);
 * afterwards they only see what they ordered.
 */
const ShopRoundPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const { roundId } = useParams();
  const rounds = useShopRounds();
  const items = useShopItems();
  const orders = useShopOrders();
  const { data: groups = [] } = useShopGroups();

  const round = rounds.data?.find((candidate) => candidate.id === roundId);
  const canManage = !!round && groups.some((group) => group.group === round.group && group.can_manage);
  const roundItems = (items.data ?? []).filter((item) => item.round === roundId && !item.archived_at);
  const myOrder = orders.data?.find((order) => order.round === roundId && order.user === user.id);

  return (
    <ShopDetailFrame
      title={round?.name ?? t('shop.round.title')}
      backPath="/shop"
      appBarActions={
        canManage && (
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={t('shop.round.manage')}
            onClick={() => navigate(`/shop/manage/rounds/${roundId}`)}
          >
            <Settings2 />
          </Button>
        )
      }
      isLoading={rounds.isLoading || items.isLoading || orders.isLoading}
      error={rounds.error ?? items.error ?? orders.error}
      onRetry={rounds.refetch}
      notFound={{
        icon: ClipboardList,
        title: t('shop.round.notFound'),
        description: t('shop.round.notFoundDescription'),
      }}
    >
      {round && (
        // A new or cancelled order starts over with the cart that belongs to it.
        <RoundDetail
          key={`${round.id}:${myOrder?.id}:${myOrder?.cancelled_at}`}
          round={round}
          items={roundItems}
          myOrder={myOrder}
        />
      )}
    </ShopDetailFrame>
  );
};

const RoundDetail = ({ round, items, myOrder }: { round: ShopRound; items: ShopItem[]; myOrder?: ShopOrder }) => {
  const { t } = useTranslation();
  const money = useMoney();
  const dialogs = useDialogs();
  const submitOrder = useSubmitRoundOrder();
  const cancelOrder = useCancelShopOrder();
  const order = myOrder?.cancelled_at ? undefined : myOrder;
  const orderedCart = cartFromOrder(order);
  const [cart, setCart] = useState(orderedCart);

  const state = roundState(round);
  // Also after a paid order was cancelled: the database takes no second order from the same person.
  const isLocked = !!myOrder?.paid_at || !!myOrder?.handed_out_at;
  const canEdit = state === 'open' && !isLocked;
  const hasChanged = JSON.stringify(cart) !== JSON.stringify(orderedCart);
  const total = money(cart.reduce((sum, line) => sum + resolveLine(line, items).price, 0));

  const addLine = async (item: ShopItem) => {
    const line = await dialogs.open(RoundItemDialog, { item });
    if (line) setCart((current) => [...current, line]);
  };
  const editLine = async (item: ShopItem, index: number) => {
    const line = await dialogs.open(RoundItemDialog, { item, line: cart[index] });
    if (line) setCart((current) => current.map((other, i) => (i === index ? line : other)));
  };
  const removeLine = (index: number) => setCart((current) => current.filter((_, position) => position !== index));

  // mutateAsync, not mutate callbacks: the refetched order changes this component's key, so it remounts
  // before per-call onSuccess would run. Errors are toasted by the global MutationCache.
  const send = () =>
    submitOrder
      .mutateAsync({ round: round.id, lines: cart })
      .then(() => toast.success(order ? t('shop.round.updated') : t('shop.round.submitted')))
      .catch(() => {});

  const cancel = async (orderId: string) => {
    const confirmed = await dialogs.confirm(t('shop.order.cancelConfirm'), {
      message: t('shop.round.cancelDescription'),
      okText: t('shop.order.cancel'),
    });
    if (!confirmed) return;
    await cancelOrder
      .mutateAsync(orderId)
      .then(() => {
        setCart([]);
        toast.success(t('shop.order.cancelled'));
      })
      .catch(() => {});
  };

  return (
    <>
      <div
        className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-3"
        style={{ paddingBottom: `calc(${canEdit ? '6.5rem' : '2rem'} + env(safe-area-inset-bottom))` }}
      >
        <DeadlineCard round={round} />

        {state === 'draft' && (
          <Alert variant="info">
            <EyeOff />
            <AlertDescription>{t('shop.round.draftHint')}</AlertDescription>
          </Alert>
        )}

        {canEdit && <ItemsSection items={items} onAdd={addLine} />}
        {state === 'open' && (
          <CartSection cart={cart} items={items} readOnly={isLocked} onEditLine={editLine} onRemoveLine={removeLine} />
        )}
        {(state === 'closed' || state === 'arrived') && <MyOrderSection order={order} />}

        {canEdit && order && (
          <DangerZone
            description={t('shop.round.cancelDescription')}
            actionLabel={t('shop.order.cancel')}
            icon={<Ban />}
            loading={cancelOrder.isPending}
            onAction={() => cancel(order.id)}
          />
        )}
      </div>

      {canEdit && (
        <BottomBar>
          <Button
            size="lg"
            className="mx-auto flex w-full max-w-2xl"
            disabled={cart.length === 0 || !hasChanged || submitOrder.isPending}
            onClick={send}
          >
            {submitOrder.isPending ? <Spinner /> : <Send />}
            {order ? t('shop.round.update', { total }) : t('shop.round.submit', { total })}
          </Button>
        </BottomBar>
      )}
    </>
  );
};

const DeadlineCard = ({ round }: { round: ShopRound }) => {
  const { t } = useTranslation();
  const deadline = useDeadline();
  return (
    <section className="flex items-start gap-3 rounded-xl border bg-card p-4">
      <Clock className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{t('shop.round.deadline', { date: deadline(round.closes_at) })}</p>
        <p className="text-xs text-muted-foreground">{t(`shop.round.stateHint.${roundState(round)}`)}</p>
      </div>
      <RoundBadge round={round} />
    </section>
  );
};

/** What can be ordered; a tap picks the variant and puts it into the cart. */
const ItemsSection = ({ items, onAdd }: { items: ShopItem[]; onAdd: (item: ShopItem) => void }) => {
  const { t } = useTranslation();
  const itemPrice = useItemPrice();
  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader icon={<ClipboardList />} title={t('shop.round.items')} count={items.length} />
      {items.map((item) => (
        <Item key={item.id} variant="outline" className="cursor-pointer" onClick={() => onAdd(item)}>
          <ItemMedia>
            <ItemPhoto item={item} className="size-12 rounded-md" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle className="w-full">
              <span className="truncate">{item.name}</span>
            </ItemTitle>
            <ItemDescription>{itemPrice(item)}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button variant="outline" size="icon" aria-label={t('shop.round.addItem', { name: item.name })}>
              <Plus />
            </Button>
          </ItemActions>
        </Item>
      ))}
    </section>
  );
};

const MyOrderSection = ({ order }: { order?: ShopOrder }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (!order) return <p className="px-1 text-sm text-muted-foreground">{t('shop.round.noOrder')}</p>;
  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader icon={<ShoppingCart />} title={t('shop.round.yourOrder')} />
      <OrderRow order={order} onClick={() => navigate(`/shop/orders/${order.id}`)} />
    </section>
  );
};

export default withProfiler(ShopRoundPage);
