import { DangerZone } from '@/components/DangerZone';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ShopOrder, ShopOrderLine, ShopRound } from '@/repository/ShopRepository';
import {
  orderTotalCents,
  useCancelShopOrder,
  useSetShopOrderStatus,
  useShopGroups,
  useShopOrders,
  useShopRounds,
} from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { Ban, Check, Circle, HandCoins, PackageCheck, Receipt, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { OrderBadges } from './OrderRow';
import { ShopDetailFrame } from './ShopDetailFrame';
import { roundState } from './shopForm';
import { useMoney } from './ShopParts';

type OrderDetailProps = {
  order: ShopOrder;
  /** The group order it belongs to; none for stock items. */
  round?: ShopRound;
  canManage: boolean;
};

/** /shop/orders/:orderId: one order with its progress; managers tick paid and handed out here. */
const ShopOrderPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { orderId } = useParams();
  const { data: orders = [], isLoading, error, refetch } = useShopOrders();
  const { data: groups = [] } = useShopGroups();
  const { data: rounds = [] } = useShopRounds();
  const order = orders.find((candidate) => candidate.id === orderId);
  const round = rounds.find((candidate) => candidate.id === order?.round);
  const canManage = !!order && groups.some((group) => group.group === order.group && group.can_manage);

  return (
    <ShopDetailFrame
      title={t('shop.order.title')}
      backPath={canManage && order.user !== user.id ? '/shop/manage' : '/shop/orders'}
      isLoading={isLoading}
      error={error}
      onRetry={refetch}
      notFound={{
        icon: Receipt,
        title: t('shop.order.notFound'),
        description: t('shop.order.notFoundDescription'),
      }}
    >
      {order && (
        <div
          className="mx-auto flex max-w-2xl flex-col gap-3 p-3"
          style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
        >
          <OrderSummary order={order} round={round} canManage={canManage} />
          {order.cancelled_at ? (
            <Alert variant="warning">
              <XCircle />
              <AlertDescription>{t('shop.order.cancelledHint')}</AlertDescription>
            </Alert>
          ) : (
            <OrderProgress order={order} round={round} canManage={canManage} />
          )}
          <CancelOrder order={order} round={round} canManage={canManage} />
        </div>
      )}
    </ShopDetailFrame>
  );
};

/** What was ordered, by whom and what it costs. */
const OrderSummary = ({ order, round, canManage }: OrderDetailProps) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const money = useMoney();
  const navigate = useNavigate();

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{t('shop.order.total')}</p>
          <p className="text-2xl font-semibold">{money(orderTotalCents(order))}</p>
          {canManage && order.user !== user.id && (
            <p className="truncate text-sm text-muted-foreground">
              {order.buyer?.displayName ?? t('shop.unknownBuyer')}
            </p>
          )}
          {round && (
            <button
              type="button"
              className="truncate text-sm text-muted-foreground underline"
              onClick={() => navigate(`/shop/rounds/${round.id}`)}
            >
              {t('shop.order.fromRound', { name: round.name })}
            </button>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          <OrderBadges order={order} />
        </div>
      </div>
      <ul className="flex flex-col divide-y">
        {order.lines.map((line) => (
          <OrderLine key={line.id} line={line} />
        ))}
      </ul>
    </section>
  );
};

const OrderLine = ({ line }: { line: ShopOrderLine }) => {
  const money = useMoney();
  // "Name: Karl · Nummer: 7"
  const fields = line.fields.map((field) => `${field.label}: ${field.value}`).join(' · ');

  return (
    <li className="flex items-center gap-3 py-2 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {line.quantity}× {line.item_name}
        </span>
        {line.variant_label && (
          <span className="block truncate text-xs text-muted-foreground">{line.variant_label}</span>
        )}
        {fields && <span className="block text-xs text-muted-foreground">{fields}</span>}
      </span>
      <span className="shrink-0">{money(line.quantity * line.unit_price_cents)}</span>
    </li>
  );
};

/** The steps of an order; shop managers tick them off. */
const OrderProgress = ({ order, round, canManage }: OrderDetailProps) => {
  const { t } = useTranslation();

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <p className="text-sm font-semibold">{t('shop.order.progress')}</p>
      <ol className="flex flex-col gap-3">
        <Step title={t('shop.order.stepOrdered')} doneAt={order.created_at} />
        {round && <Step title={t('shop.order.stepArrived')} doneAt={round.arrived_at} />}
        <Step title={t('shop.order.stepPaid')} doneAt={order.paid_at} />
        <Step title={t('shop.order.stepHandedOut')} doneAt={order.handed_out_at} />
      </ol>
      {!canManage && !order.paid_at && <p className="text-xs text-muted-foreground">{t('shop.order.payHint')}</p>}
      {canManage && <StatusButtons order={order} />}
    </section>
  );
};

/** One step of the order; `doneAt` is null while it is still to come. */
const Step = ({ title, doneAt }: { title: string; doneAt: string | null }) => {
  const { i18n } = useTranslation();
  return (
    <li className="flex items-center gap-3">
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full',
          doneAt ? 'bg-success text-success-foreground' : 'bg-muted text-muted-foreground'
        )}
      >
        {doneAt ? <Check className="size-3.5" /> : <Circle className="size-3" />}
      </span>
      <span className={cn('min-w-0 flex-1 text-sm', !doneAt && 'text-muted-foreground')}>{title}</span>
      {doneAt && (
        <span className="shrink-0 text-xs text-muted-foreground">
          {new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' }).format(new Date(doneAt))}
        </span>
      )}
    </li>
  );
};

const StatusButtons = ({ order }: { order: ShopOrder }) => {
  const { t } = useTranslation();
  const setStatus = useSetShopOrderStatus();
  const isPaid = !!order.paid_at;
  const isHandedOut = !!order.handed_out_at;

  const savePaid = (paid: boolean) =>
    setStatus.mutate(
      { order: order.id, paid },
      { onSuccess: () => toast.success(paid ? t('shop.order.paidSet') : t('shop.order.paidUnset')) }
    );
  const saveHandedOut = (handedOut: boolean) =>
    setStatus.mutate(
      { order: order.id, handedOut },
      { onSuccess: () => toast.success(handedOut ? t('shop.order.handedOutSet') : t('shop.order.handedOutUnset')) }
    );
  const isSaving = (status: 'paid' | 'handedOut') => setStatus.isPending && setStatus.variables?.[status] !== undefined;

  // The filled button is the next thing to do.
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <Button variant={isPaid ? 'outline' : 'default'} disabled={setStatus.isPending} onClick={() => savePaid(!isPaid)}>
        {isSaving('paid') ? <Spinner /> : <HandCoins />}
        {isPaid ? t('shop.order.unsetPaid') : t('shop.order.setPaid')}
      </Button>
      <Button
        variant={isPaid && !isHandedOut ? 'default' : 'outline'}
        disabled={setStatus.isPending}
        onClick={() => saveHandedOut(!isHandedOut)}
      >
        {isSaving('handedOut') ? <Spinner /> : <PackageCheck />}
        {isHandedOut ? t('shop.order.unsetHandedOut') : t('shop.order.setHandedOut')}
      </Button>
    </div>
  );
};

/**
 * Buyers can cancel until the order is paid or handed out, and an order of a group order only until its deadline.
 * Managers always can.
 */
const CancelOrder = ({ order, round, canManage }: OrderDetailProps) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const cancelOrder = useCancelShopOrder();

  const isOwn = order.user === user.id;
  const isRoundOpen = !order.round || (!!round && roundState(round) === 'open');
  const canBuyerCancel = isOwn && !order.paid_at && !order.handed_out_at && isRoundOpen;
  const consequence = order.paid_at ? t('shop.order.cancelPaidHint') : t('shop.order.cancelDescription');

  const handleCancel = async () => {
    const confirmed = await dialogs.confirm(t('shop.order.cancelConfirm'), {
      message: consequence,
      okText: t('shop.order.cancel'),
    });
    if (!confirmed) return;
    cancelOrder.mutate(order.id, {
      onSuccess: () => {
        toast.success(t('shop.order.cancelled'));
        if (!canManage) navigate('/shop/orders', { replace: true });
      },
    });
  };

  // Decided in here and not by the page: if this part disappeared when the cancelled order arrives, the message above
  // would never show.
  if (order.cancelled_at) return null;
  if (canManage || canBuyerCancel) {
    return (
      <DangerZone
        description={consequence}
        actionLabel={t('shop.order.cancel')}
        icon={<Ban />}
        loading={cancelOrder.isPending}
        onAction={handleCancel}
      />
    );
  }
  return isOwn && <p className="px-1 text-xs text-muted-foreground">{t('shop.order.cannotCancel')}</p>;
};

export default withProfiler(ShopOrderPage);
