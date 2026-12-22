import { DangerZone } from '@/components/DangerZone';
import { ListError } from '@/components/list/ListParts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ShopOrder, ShopRound } from '@/repository/ShopRepository';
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
import { lineFieldsText, OrderBadges, useMoney } from './ShopParts';
import { roundState } from './shopForm';

const Step = ({ done, title, date }: { done: boolean; title: string; date: string | null }) => {
  const { i18n } = useTranslation();
  return (
    <li className="flex items-center gap-3">
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full',
          done ? 'bg-success text-success-foreground' : 'bg-muted text-muted-foreground'
        )}
      >
        {done ? <Check className="size-3.5" /> : <Circle className="size-3" />}
      </span>
      <span className={cn('min-w-0 flex-1 text-sm', !done && 'text-muted-foreground')}>{title}</span>
      {date && (
        <span className="shrink-0 text-xs text-muted-foreground">
          {new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' }).format(new Date(date))}
        </span>
      )}
    </li>
  );
};

const OrderDetail = ({ order, round, canManage }: { order: ShopOrder; round?: ShopRound; canManage: boolean }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const money = useMoney();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const setStatus = useSetShopOrderStatus();
  const cancel = useCancelShopOrder();

  const own = order.user === user.id;
  const cancelled = !!order.cancelled_at;
  const roundOpen = !order.round || (!!round && roundState(round) === 'open');
  const canCancel = !cancelled && (canManage || (own && !order.paid_at && !order.handed_out_at && roundOpen));
  const pending = (key: 'paid' | 'handedOut') => setStatus.isPending && setStatus.variables?.[key] !== undefined;

  const toggle = (key: 'paid' | 'handedOut', value: boolean) =>
    setStatus.mutate(
      { order: order.id, [key]: value },
      { onSuccess: () => toast.success(t(`shop.order.${key}${value ? 'Set' : 'Unset'}`)) }
    );

  const handleCancel = async () => {
    const message = order.paid_at ? t('shop.order.cancelPaidHint') : t('shop.order.cancelDescription');
    if (!(await dialogs.confirm(t('shop.order.cancelConfirm'), { message, okText: t('shop.order.cancel') }))) return;
    cancel.mutate(order.id, {
      onSuccess: () => {
        toast.success(t('shop.order.cancelled'));
        if (!canManage) navigate('/shop/orders', { replace: true });
      },
    });
  };

  return (
    <div
      className="mx-auto flex max-w-2xl flex-col gap-3 p-3"
      style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
    >
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{t('shop.order.total')}</p>
            <p className="text-2xl font-semibold">{money(orderTotalCents(order))}</p>
            {canManage && !own && (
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
            <li key={line.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {line.quantity}× {line.item_name}
                </span>
                {line.variant_label && (
                  <span className="block truncate text-xs text-muted-foreground">{line.variant_label}</span>
                )}
                {line.fields.length > 0 && (
                  <span className="block text-xs text-muted-foreground">{lineFieldsText(line)}</span>
                )}
              </span>
              <span className="shrink-0">{money(line.quantity * line.unit_price_cents)}</span>
            </li>
          ))}
        </ul>
      </section>

      {cancelled ? (
        <Alert variant="warning">
          <XCircle />
          <AlertDescription>{t('shop.order.cancelledHint')}</AlertDescription>
        </Alert>
      ) : (
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <p className="text-sm font-semibold">{t('shop.order.progress')}</p>
          <ol className="flex flex-col gap-3">
            <Step done title={t('shop.order.stepOrdered')} date={order.created_at} />
            {round && <Step done={!!round.arrived_at} title={t('shop.order.stepArrived')} date={round.arrived_at} />}
            <Step done={!!order.paid_at} title={t('shop.order.stepPaid')} date={order.paid_at} />
            <Step done={!!order.handed_out_at} title={t('shop.order.stepHandedOut')} date={order.handed_out_at} />
          </ol>
          {!canManage && !order.paid_at && <p className="text-xs text-muted-foreground">{t('shop.order.payHint')}</p>}
          {canManage && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                variant={order.paid_at ? 'outline' : 'default'}
                disabled={setStatus.isPending}
                onClick={() => toggle('paid', !order.paid_at)}
              >
                {pending('paid') ? <Spinner /> : <HandCoins />}
                {order.paid_at ? t('shop.order.unsetPaid') : t('shop.order.setPaid')}
              </Button>
              <Button
                variant={order.handed_out_at || !order.paid_at ? 'outline' : 'default'}
                disabled={setStatus.isPending}
                onClick={() => toggle('handedOut', !order.handed_out_at)}
              >
                {pending('handedOut') ? <Spinner /> : <PackageCheck />}
                {order.handed_out_at ? t('shop.order.unsetHandedOut') : t('shop.order.setHandedOut')}
              </Button>
            </div>
          )}
        </section>
      )}

      {canCancel && (
        <DangerZone
          description={order.paid_at ? t('shop.order.cancelPaidHint') : t('shop.order.cancelDescription')}
          actionLabel={t('shop.order.cancel')}
          icon={<Ban />}
          loading={cancel.isPending}
          onAction={handleCancel}
        />
      )}
      {!canCancel && !cancelled && own && (
        <p className="px-1 text-xs text-muted-foreground">{t('shop.order.cannotCancel')}</p>
      )}
    </div>
  );
};

/** /shop/orders/:orderId: one order with its progress; managers tick paid and handed out here. */
const ShopOrderPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { orderId } = useParams();
  const { data: orders, isLoading, error, refetch } = useShopOrders();
  const { data: groups = [] } = useShopGroups();
  const { data: rounds = [] } = useShopRounds();
  const order = orders?.find((x) => x.id === orderId);
  const round = rounds.find((r) => r.id === order?.round);
  const canManage = !!order && groups.some((g) => g.group === order.group && g.can_manage);

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('shop.order.title')}
        primaryAction="back"
        navigateBackPath={canManage && order?.user !== user.id ? '/shop/manage' : '/shop/orders'}
        user={user}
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
            onRetry={() => refetch()}
          />
        </div>
      )}
      {!isLoading && !error && !order && (
        <Empty className="mt-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Receipt />
            </EmptyMedia>
            <EmptyTitle>{t('shop.order.notFound')}</EmptyTitle>
            <EmptyDescription>{t('shop.order.notFoundDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {order && <OrderDetail order={order} round={round} canManage={canManage} />}
    </div>
  );
};

export default withProfiler(ShopOrderPage);
