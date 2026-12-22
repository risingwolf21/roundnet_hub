import { DangerZone } from '@/components/DangerZone';
import { ListError, ListSectionHeader } from '@/components/list/ListParts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { ShopCartLine, ShopItem, ShopOrder, ShopRound } from '@/repository/ShopRepository';
import {
  useCancelShopOrder,
  useShopGroups,
  useShopItems,
  useShopOrders,
  useShopRounds,
  useSubmitRoundOrder,
} from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { Ban, ClipboardList, Clock, EyeOff, Plus, Send, Settings2, ShoppingCart, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { RoundItemDialog } from './dialogs/RoundItemDialog';
import { ItemPhoto, OrderRow, RoundBadge, useDeadline, useItemPrice, useMoney } from './ShopParts';
import { roundState, unitPrice } from './shopForm';

const cartFromOrder = (order: ShopOrder | undefined): ShopCartLine[] =>
  (order && !order.cancelled_at ? order.lines : []).flatMap((line) =>
    line.variant
      ? [
          {
            variant: line.variant,
            quantity: line.quantity,
            fields: Object.fromEntries(line.fields.map((f) => [f.field, f.value])),
          },
        ]
      : []
  );

const RoundDetail = ({ round, items, order }: { round: ShopRound; items: ShopItem[]; order?: ShopOrder }) => {
  const { t } = useTranslation();
  const money = useMoney();
  const itemPrice = useItemPrice();
  const deadline = useDeadline();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const submit = useSubmitRoundOrder();
  const cancel = useCancelShopOrder();
  const initial = cartFromOrder(order);
  const [cart, setCart] = useState<ShopCartLine[]>(initial);

  const state = roundState(round);
  const isOpen = state === 'open';
  const locked = !!order && (!!order.paid_at || !!order.handed_out_at);
  const canEdit = isOpen && !locked;
  const findItem = (variant: string) => items.find((i) => i.variants.some((v) => v.id === variant));
  const total = cart.reduce((sum, line) => {
    const item = findItem(line.variant);
    return (
      sum +
      line.quantity *
        (item
          ? unitPrice(
              item,
              item.variants.find((v) => v.id === line.variant),
              line.fields
            )
          : 0)
    );
  }, 0);
  const changed = JSON.stringify(cart) !== JSON.stringify(initial);

  const editLine = async (item: ShopItem, index?: number) => {
    const line = await dialogs.open(RoundItemDialog, { item, line: index === undefined ? undefined : cart[index] });
    if (!line) return;
    setCart((prev) => (index === undefined ? [...prev, line] : prev.map((x, i) => (i === index ? line : x))));
  };

  // mutateAsync, not mutate callbacks: the refetched order changes this component's key, so it remounts
  // before per-call onSuccess would run. Errors are toasted by the global MutationCache.
  const send = () =>
    submit
      .mutateAsync({ round: round.id, lines: cart })
      .then(() => toast.success(order && !order.cancelled_at ? t('shop.round.updated') : t('shop.round.submitted')))
      .catch(() => {});

  const handleCancel = async () => {
    if (
      !order ||
      !(await dialogs.confirm(t('shop.order.cancelConfirm'), {
        message: t('shop.round.cancelDescription'),
        okText: t('shop.order.cancel'),
      }))
    )
      return;
    await cancel
      .mutateAsync(order.id)
      .then(() => {
        setCart([]);
        toast.success(t('shop.order.cancelled'));
      })
      .catch(() => {});
  };

  const activeOrder = order && !order.cancelled_at ? order : undefined;

  return (
    <>
      <div
        className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-3"
        style={{ paddingBottom: `calc(${canEdit ? '6.5rem' : '2rem'} + env(safe-area-inset-bottom))` }}
      >
        <section className="flex items-start gap-3 rounded-xl border bg-card p-4">
          <Clock className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{t('shop.round.deadline', { date: deadline(round.closes_at) })}</p>
            <p className="text-xs text-muted-foreground">{t(`shop.round.stateHint.${state}`)}</p>
          </div>
          <RoundBadge round={round} />
        </section>

        {state === 'draft' && (
          <Alert variant="info">
            <EyeOff />
            <AlertDescription>{t('shop.round.draftHint')}</AlertDescription>
          </Alert>
        )}

        {canEdit && (
          <section className="flex flex-col gap-2">
            <ListSectionHeader icon={<ClipboardList />} title={t('shop.round.items')} count={items.length} />
            {items.map((item) => (
              <Item key={item.id} variant="outline" className="cursor-pointer" onClick={() => editLine(item)}>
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
        )}

        {(canEdit || (isOpen && locked)) && (
          <section className="flex flex-col gap-2">
            <ListSectionHeader icon={<ShoppingCart />} title={t('shop.round.cart')} count={cart.length} />
            {cart.length === 0 && <p className="px-1 text-sm text-muted-foreground">{t('shop.round.cartEmpty')}</p>}
            {cart.map((line, index) => {
              const item = findItem(line.variant);
              const variant = item?.variants.find((v) => v.id === line.variant);
              const details = [
                [variant?.value1, variant?.value2].filter(Boolean).join(' · '),
                ...(item?.fields ?? []).flatMap((f) => (line.fields[f.id] ? [`${f.label}: ${line.fields[f.id]}`] : [])),
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <Item
                  key={index}
                  variant="outline"
                  className={canEdit ? 'cursor-pointer' : undefined}
                  onClick={() => canEdit && item && editLine(item, index)}
                >
                  <ItemContent>
                    <ItemTitle className="w-full">
                      <span className="truncate">
                        {line.quantity}× {item?.name ?? '?'}
                      </span>
                    </ItemTitle>
                    {details && <ItemDescription className="line-clamp-2">{details}</ItemDescription>}
                  </ItemContent>
                  <ItemActions className="gap-1">
                    <span className="text-sm font-semibold">
                      {money(line.quantity * (item ? unitPrice(item, variant, line.fields) : 0))}
                    </span>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('shop.round.removeLine', { name: item?.name ?? '' })}
                        onClick={(e) => {
                          e.stopPropagation();
                          setCart((prev) => prev.filter((_, i) => i !== index));
                        }}
                      >
                        <X />
                      </Button>
                    )}
                  </ItemActions>
                </Item>
              );
            })}
            {locked && <p className="px-1 text-xs text-muted-foreground">{t('shop.round.lockedHint')}</p>}
          </section>
        )}

        {!isOpen &&
          state !== 'draft' &&
          (activeOrder ? (
            <section className="flex flex-col gap-2">
              <ListSectionHeader icon={<ShoppingCart />} title={t('shop.round.yourOrder')} />
              <OrderRow order={activeOrder} onClick={() => navigate(`/shop/orders/${activeOrder.id}`)} />
            </section>
          ) : (
            <p className="px-1 text-sm text-muted-foreground">{t('shop.round.noOrder')}</p>
          ))}

        {canEdit && activeOrder && (
          <DangerZone
            description={t('shop.round.cancelDescription')}
            actionLabel={t('shop.order.cancel')}
            icon={<Ban />}
            loading={cancel.isPending}
            onAction={handleCancel}
          />
        )}
      </div>

      {canEdit && (
        <div
          className="fixed inset-x-0 z-50 border-t bg-background/95 pt-3 pr-[calc(1rem+env(safe-area-inset-right))] pl-[calc(1rem+env(safe-area-inset-left))] shadow-lg backdrop-blur"
          style={{
            bottom: 'var(--tab-bar, 0px)',
            paddingBottom: 'calc(0.75rem + max(0px, env(safe-area-inset-bottom) - var(--tab-bar, 0px)))',
          }}
        >
          <Button
            size="lg"
            className="mx-auto flex w-full max-w-2xl"
            disabled={cart.length === 0 || !changed || submit.isPending}
            onClick={send}
          >
            {submit.isPending ? <Spinner /> : <Send />}
            {activeOrder
              ? t('shop.round.update', { total: money(total) })
              : t('shop.round.submit', { total: money(total) })}
          </Button>
        </div>
      )}
    </>
  );
};

/** /shop/rounds/:roundId: a group order; members fill their cart and send it until the deadline. */
const ShopRoundPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const { roundId } = useParams();
  const rounds = useShopRounds();
  const items = useShopItems();
  const orders = useShopOrders();
  const { data: groups = [] } = useShopGroups();
  const round = rounds.data?.find((r) => r.id === roundId);
  const canManage = !!round && groups.some((g) => g.group === round.group && g.can_manage);
  const roundItems = (items.data ?? []).filter((i) => i.round === roundId && !i.archived_at);
  const order = orders.data?.find((o) => o.round === roundId && o.user === user.id);
  const isLoading = rounds.isLoading || items.isLoading || orders.isLoading;
  const error = rounds.error ?? items.error ?? orders.error;

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={round?.name ?? t('shop.round.title')}
        primaryAction="back"
        navigateBackPath="/shop"
        user={user}
        actions={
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
      />
      {isLoading && (
        <div className="mx-auto max-w-2xl p-3">
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      )}
      {!isLoading && error && (
        <div className="p-3">
          <ListError
            title={t('shop.loadError')}
            description={error.message}
            retryLabel={t('challenge.list.retry')}
            onRetry={() => rounds.refetch()}
          />
        </div>
      )}
      {!isLoading && !error && !round && (
        <Empty className="mt-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClipboardList />
            </EmptyMedia>
            <EmptyTitle>{t('shop.round.notFound')}</EmptyTitle>
            <EmptyDescription>{t('shop.round.notFoundDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {!isLoading && round && (
        <RoundDetail
          key={`${round.id}:${order?.id}:${order?.cancelled_at}`}
          round={round}
          items={roundItems}
          order={order}
        />
      )}
    </div>
  );
};

export default withProfiler(ShopRoundPage);
