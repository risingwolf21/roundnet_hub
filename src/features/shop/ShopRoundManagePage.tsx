import { DangerZone } from '@/components/DangerZone';
import { ListSectionHeader } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { ShopGroup, ShopItem, ShopOrder, ShopRound } from '@/repository/ShopRepository';
import { useDeleteShopRound, useShopGroups, useShopItems, useShopOrders, useShopRounds } from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { ClipboardList, Package, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ShopItemDialog } from './dialogs/ShopItemDialog';
import { ShopRoundDialog } from './dialogs/ShopRoundDialog';
import { RoundStatusCard } from './manage/RoundStatusCard';
import { RoundSummary } from './manage/RoundSummary';
import { OrderRow } from './OrderRow';
import { ShopDetailFrame } from './ShopDetailFrame';
import { roundState } from './shopForm';
import { ItemPhoto, useItemPrice } from './ShopParts';

/** /shop/manage/rounds/:roundId: a group order for shop managers: open, close, items, totals, supplier CSV, orders. */
const ShopRoundManagePage = () => {
  const { t } = useTranslation();
  const { roundId } = useParams();
  const rounds = useShopRounds();
  const items = useShopItems();
  const orders = useShopOrders();
  const groups = useShopGroups();
  const round = rounds.data?.find((candidate) => candidate.id === roundId);
  const group = groups.data?.find((candidate) => candidate.group === round?.group && candidate.can_manage);

  return (
    <ShopDetailFrame
      title={round?.name ?? t('shop.round.title')}
      backPath="/shop/manage"
      appBarActions={round && group && <EditRoundButton round={round} group={group} />}
      isLoading={rounds.isLoading || items.isLoading || orders.isLoading || groups.isLoading}
      widthClassName="max-w-3xl"
      error={rounds.error ?? items.error ?? orders.error ?? groups.error}
      onRetry={rounds.refetch}
      notFound={{
        icon: ClipboardList,
        title: t('shop.round.notFound'),
        description: t('shop.round.notFoundDescription'),
      }}
    >
      {round && group && (
        <RoundManage
          round={round}
          group={group}
          items={(items.data ?? []).filter((item) => item.round === round.id)}
          orders={(orders.data ?? []).filter((order) => order.round === round.id)}
        />
      )}
    </ShopDetailFrame>
  );
};

/** Name and deadline can be changed until the round closes. */
const EditRoundButton = ({ round, group }: { round: ShopRound; group: ShopGroup }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const state = roundState(round);
  if (state === 'closed' || state === 'arrived') return null;

  return (
    <Button
      variant="ghost"
      size="icon-lg"
      aria-label={t('shop.rounds.editTitle')}
      onClick={() => dialogs.open(ShopRoundDialog, { round, groups: [group] })}
    >
      <Pencil />
    </Button>
  );
};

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
  const state = roundState(round);
  const hasItems = items.some((item) => !item.archived_at);

  return (
    <div
      className="mx-auto flex max-w-3xl flex-col gap-3 p-3"
      style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
    >
      <RoundStatusCard round={round} group={group} hasItems={hasItems} />
      <RoundItems round={round} group={group} items={items} />
      {state !== 'draft' && <RoundSummary round={round} items={items} orders={orders} />}
      {orders.length > 0 && <RoundOrders orders={orders} />}
      {state === 'draft' && <DeleteDraft round={round} />}
    </div>
  );
};

const RoundItems = ({ round, group, items }: { round: ShopRound; group: ShopGroup; items: ShopItem[] }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const itemPrice = useItemPrice();
  const currentItems = items.filter((item) => !item.archived_at);
  const openItem = (item?: ShopItem) => dialogs.open(ShopItemDialog, { item, groups: [group], round });

  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader icon={<Package />} title={t('shop.rounds.items')} count={currentItems.length} />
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
              {item.fields.length > 0 && ` · ${item.fields.map((field) => field.label).join(', ')}`}
              {item.archived_at && ` · ${t('shop.rounds.itemArchived')}`}
            </ItemDescription>
          </ItemContent>
        </Item>
      ))}
      {roundState(round) !== 'arrived' && (
        <Button variant="outline" className="self-start" onClick={() => openItem()}>
          <Plus />
          {t('shop.manage.addItem')}
        </Button>
      )}
    </section>
  );
};

const RoundOrders = ({ orders }: { orders: ShopOrder[] }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const activeOrders = orders.filter((order) => !order.cancelled_at);

  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader icon={<Receipt />} title={t('shop.rounds.orders')} count={activeOrders.length} />
      {orders.map((order) => (
        <OrderRow key={order.id} order={order} showBuyer onClick={() => navigate(`/shop/orders/${order.id}`)} />
      ))}
    </section>
  );
};

const DeleteDraft = ({ round }: { round: ShopRound }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const deleteRound = useDeleteShopRound();

  const handleDelete = async () => {
    const confirmed = await dialogs.confirm(t('shop.rounds.deleteConfirm'), {
      message: t('shop.rounds.deleteDescription'),
      okText: t('shop.rounds.delete'),
    });
    if (!confirmed) return;
    // mutateAsync, not mutate callbacks: the page no longer finds the round by then, so this part is gone.
    await deleteRound
      .mutateAsync(round)
      .then(() => {
        toast.success(t('shop.rounds.deleted'));
        navigate('/shop/manage', { replace: true });
      })
      .catch(() => {}); // The mutation cache shows the error.
  };

  return (
    <DangerZone
      description={t('shop.rounds.deleteDescription')}
      actionLabel={t('shop.rounds.delete')}
      icon={<Trash2 />}
      loading={deleteRound.isPending}
      onAction={handleDelete}
    />
  );
};

export default withProfiler(ShopRoundManagePage);
