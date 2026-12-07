import { sideBar, SideBarTone } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { useCurrency } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';
import { ShopItem, ShopOrder } from '@/repository/ShopRepository';
import { orderTotalCents } from '@/tanstack/shop';
import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Formats cents as euros ("35,00 €"). */
export const useMoney = () => {
  const format = useCurrency();
  return (cents: number) => format(cents / 100);
};

export const totalStock = (item: ShopItem) => item.variants.reduce((sum, v) => sum + v.stock, 0);

export const ItemPhoto = ({ item, className }: { item: ShopItem; className?: string }) =>
  item.images[0] ? (
    <img src={item.images[0].url} alt="" loading="lazy" className={cn('bg-muted object-cover', className)} />
  ) : (
    <span className={cn('flex items-center justify-center bg-muted text-muted-foreground', className)}>
      <Package className="size-1/3" aria-hidden />
    </span>
  );

export const orderTone = (order: ShopOrder): SideBarTone =>
  order.cancelled_at ? 'neutral' : order.paid_at && order.handed_out_at ? 'success' : !order.paid_at ? 'warning' : 'info';

export const OrderBadges = ({ order }: { order: ShopOrder }) => {
  const { t } = useTranslation();
  if (order.cancelled_at) return <Badge variant="destructive">{t('shop.status.cancelled')}</Badge>;
  return (
    <>
      <Badge variant={order.paid_at ? 'success' : 'warning'}>{order.paid_at ? t('shop.status.paid') : t('shop.status.unpaid')}</Badge>
      <Badge variant={order.handed_out_at ? 'success' : 'secondary'}>
        {order.handed_out_at ? t('shop.status.handedOut') : t('shop.status.notHandedOut')}
      </Badge>
    </>
  );
};

/** One order: what was ordered, the total and its state; with `showBuyer` also who ordered it. */
export const OrderRow = ({ order, showBuyer, onClick }: { order: ShopOrder; showBuyer?: boolean; onClick: () => void }) => {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const what = order.lines.map((l) => `${l.quantity}× ${l.item_name}${l.variant_label ? ` (${l.variant_label})` : ''}`).join(', ');
  return (
    <Item variant="outline" className={cn('cursor-pointer', sideBar(orderTone(order)))} onClick={onClick}>
      <ItemContent>
        <ItemTitle className="w-full">
          <span className="line-clamp-2">{showBuyer ? (order.buyer?.displayName ?? t('shop.unknownBuyer')) : what}</span>
        </ItemTitle>
        <ItemDescription className="line-clamp-2">
          {showBuyer && `${what} · `}
          {new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' }).format(new Date(order.created_at))}
        </ItemDescription>
        <div className="mt-1 flex flex-wrap gap-1">
          <OrderBadges order={order} />
        </div>
      </ItemContent>
      <ItemActions className="self-start text-sm font-semibold">{money(orderTotalCents(order))}</ItemActions>
    </Item>
  );
};
