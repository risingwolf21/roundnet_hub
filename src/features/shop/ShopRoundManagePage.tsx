import { DangerZone } from '@/components/DangerZone';
import { ListError, ListSectionHeader } from '@/components/list/ListParts';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ShopGroup, ShopItem, ShopOrder, ShopRound } from '@/repository/ShopRepository';
import {
  orderTotalCents,
  useDeleteShopRound,
  useShopGroups,
  useShopItems,
  useShopOrders,
  useShopRounds,
  useUpdateShopRound,
} from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import {
  ClipboardList,
  Download,
  Lock,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ShopItemDialog } from './dialogs/ShopItemDialog';
import { ShopRoundDialog } from './dialogs/ShopRoundDialog';
import { ItemPhoto, OrderRow, RoundBadge, useDeadline, useItemPrice, useMoney } from './ShopParts';
import { roundState } from './shopForm';
import { supplierCsv } from './supplierCsv';

const RoundManage = ({
  round,
  group,
  items,
  orders,
}: {
  round: ShopRound;
  group: ShopGroup;
  items: ShopItem[];
  orders: ShopOrder[];
}) => {
  const { t } = useTranslation();
  const money = useMoney();
  const itemPrice = useItemPrice();
  const deadline = useDeadline();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const update = useUpdateShopRound();
  const remove = useDeleteShopRound();
  const state = roundState(round);

  const current = items.filter((i) => !i.archived_at);
  const active = orders.filter((o) => !o.cancelled_at);
  const pieces = active.flatMap((o) => o.lines).reduce((sum, l) => sum + l.quantity, 0);
  const totals = Object.entries(
    active
      .flatMap((o) => o.lines)
      .reduce<Record<string, number>>((acc, l) => {
        const key = [l.item_name, l.variant_label].filter(Boolean).join(' · ');
        acc[key] = (acc[key] ?? 0) + l.quantity;
        return acc;
      }, {})
  ).sort(([a], [b]) => a.localeCompare(b));

  const openItem = (item?: ShopItem) => dialogs.open(ShopItemDialog, { item, groups: [group], round });

  const setState = async (
    changes: Parameters<typeof update.mutate>[0],
    confirm: { title: string; message: string; ok: string },
    done: string
  ) => {
    if (!(await dialogs.confirm(confirm.title, { message: confirm.message, okText: confirm.ok }))) return;
    update.mutate(changes, { onSuccess: () => toast.success(done) });
  };

  const openRound = () => {
    if (new Date(round.closes_at).getTime() <= Date.now()) {
      dialogs.open(ShopRoundDialog, { round, groups: [group] });
      return;
    }
    setState(
      { id: round.id, opened_at: new Date().toISOString() },
      { title: t('shop.rounds.openConfirm'), message: t('shop.rounds.openDescription'), ok: t('shop.rounds.open') },
      t('shop.rounds.opened')
    );
  };

  const downloadCsv = () => {
    const csv = supplierCsv(items, orders, { item: t('shop.rounds.csvItem'), buyer: t('shop.rounds.csvBuyer') });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${round.name.replace(/[\\/:*?"<>|]/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async () => {
    if (
      !(await dialogs.confirm(t('shop.rounds.deleteConfirm'), {
        message: t('shop.rounds.deleteDescription'),
        okText: t('shop.rounds.delete'),
      }))
    )
      return;
    remove.mutate(round, {
      onSuccess: () => {
        toast.success(t('shop.rounds.deleted'));
        navigate('/shop/manage', { replace: true });
      },
    });
  };

  return (
    <div
      className="mx-auto flex max-w-3xl flex-col gap-3 p-3"
      style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
    >
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{t('shop.round.deadline', { date: deadline(round.closes_at) })}</p>
            <p className="text-xs text-muted-foreground">{t(`shop.rounds.stateHint.${state}`)}</p>
          </div>
          <RoundBadge round={round} />
        </div>
        {state === 'draft' && (
          <Button disabled={current.length === 0 || update.isPending} onClick={openRound}>
            {update.isPending ? <Spinner /> : <Send />}
            {t('shop.rounds.open')}
          </Button>
        )}
        {state === 'draft' && current.length === 0 && (
          <p className="text-xs text-muted-foreground">{t('shop.rounds.needsItems')}</p>
        )}
        {state === 'open' && (
          <Button
            variant="outline"
            disabled={update.isPending}
            onClick={() =>
              setState(
                { id: round.id, closed_at: new Date().toISOString() },
                {
                  title: t('shop.rounds.closeConfirm'),
                  message: t('shop.rounds.closeDescription'),
                  ok: t('shop.rounds.close'),
                },
                t('shop.rounds.closed')
              )
            }
          >
            {update.isPending ? <Spinner /> : <Lock />}
            {t('shop.rounds.close')}
          </Button>
        )}
        {state === 'closed' && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              disabled={update.isPending}
              onClick={() =>
                setState(
                  { id: round.id, arrived_at: new Date().toISOString() },
                  {
                    title: t('shop.rounds.arrivedConfirm'),
                    message: t('shop.rounds.arrivedDescription'),
                    ok: t('shop.rounds.arrived'),
                  },
                  t('shop.rounds.arrivedDone')
                )
              }
            >
              {update.isPending ? <Spinner /> : <PackageCheck />}
              {t('shop.rounds.arrived')}
            </Button>
            <Button
              variant="outline"
              onClick={() => dialogs.open(ShopRoundDialog, { round, groups: [group], reopen: true })}
            >
              <RotateCcw />
              {t('shop.rounds.reopen')}
            </Button>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <ListSectionHeader icon={<Package />} title={t('shop.rounds.items')} count={current.length} />
        {items.map((item) => (
          <Item
            key={item.id}
            variant="outline"
            className={cn('cursor-pointer', item.archived_at && 'opacity-60')}
            onClick={() => openItem(item)}
          >
            <ItemMedia>
              <ItemPhoto item={item} className="size-12 rounded-md" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle className="w-full">
                <span className="truncate">{item.name}</span>
              </ItemTitle>
              <ItemDescription>
                {itemPrice(item)}
                {item.fields.length > 0 && ` · ${item.fields.map((f) => f.label).join(', ')}`}
                {item.archived_at && ` · ${t('shop.rounds.itemArchived')}`}
              </ItemDescription>
            </ItemContent>
          </Item>
        ))}
        {state !== 'arrived' && (
          <Button variant="outline" className="self-start" onClick={() => openItem()}>
            <Plus />
            {t('shop.manage.addItem')}
          </Button>
        )}
      </section>

      {state !== 'draft' && (
        <section className="flex flex-col gap-2">
          <ListSectionHeader icon={<ClipboardList />} title={t('shop.rounds.summary')} />
          <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
            {totals.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('shop.rounds.noOrders')}</p>
            ) : (
              <ul className="flex flex-col divide-y text-sm">
                {totals.map(([label, count]) => (
                  <li key={label} className="flex items-center justify-between gap-3 py-1.5">
                    <span className="min-w-0 truncate">{label}</span>
                    <span className="shrink-0 font-semibold">{count}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-sm text-muted-foreground">
              {t('shop.rounds.totals', {
                pieces,
                count: active.length,
                total: money(active.reduce((sum, o) => sum + orderTotalCents(o), 0)),
              })}
            </p>
            <Button variant="outline" className="self-start" disabled={pieces === 0} onClick={downloadCsv}>
              <Download />
              {t('shop.rounds.csv')}
            </Button>
          </div>
        </section>
      )}

      {orders.length > 0 && (
        <section className="flex flex-col gap-2">
          <ListSectionHeader icon={<Receipt />} title={t('shop.rounds.orders')} count={active.length} />
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} showBuyer onClick={() => navigate(`/shop/orders/${order.id}`)} />
          ))}
        </section>
      )}

      {state === 'draft' && (
        <DangerZone
          description={t('shop.rounds.deleteDescription')}
          actionLabel={t('shop.rounds.delete')}
          icon={<Trash2 />}
          loading={remove.isPending}
          onAction={handleDelete}
        />
      )}
    </div>
  );
};

/** /shop/manage/rounds/:roundId: a group order for shop managers: open, close, items, totals, supplier CSV, orders. */
const ShopRoundManagePage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const { roundId } = useParams();
  const rounds = useShopRounds();
  const items = useShopItems();
  const orders = useShopOrders();
  const groups = useShopGroups();
  const round = rounds.data?.find((r) => r.id === roundId);
  const group = groups.data?.find((g) => g.group === round?.group && g.can_manage);
  const isLoading = rounds.isLoading || items.isLoading || orders.isLoading || groups.isLoading;
  const error = rounds.error ?? items.error ?? orders.error ?? groups.error;
  const editable = !!round && !!group && ['draft', 'open'].includes(roundState(round));

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={round?.name ?? t('shop.round.title')}
        primaryAction="back"
        navigateBackPath="/shop/manage"
        user={user}
        actions={
          editable && (
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={t('shop.rounds.editTitle')}
              onClick={() => dialogs.open(ShopRoundDialog, { round, groups: [group] })}
            >
              <Pencil />
            </Button>
          )
        }
      />
      {isLoading && (
        <div className="mx-auto max-w-3xl p-3">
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
      {!isLoading && !error && (!round || !group) && (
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
      {!isLoading && round && group && (
        <RoundManage
          round={round}
          group={group}
          items={(items.data ?? []).filter((i) => i.round === round.id)}
          orders={(orders.data ?? []).filter((o) => o.round === round.id)}
        />
      )}
    </div>
  );
};

export default withProfiler(ShopRoundManagePage);
