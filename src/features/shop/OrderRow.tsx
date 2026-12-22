import { sideBar, SideBarTone } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import { ShopOrder, ShopOrderLine } from '@/repository/ShopRepository';
import { orderTotalCents } from '@/tanstack/shop';
import { useTranslation } from 'react-i18next';
import { useMoney } from './ShopParts';

/** One order: what was ordered, the total and its state; with `showBuyer` also who ordered it. */
export const OrderRow = ({
  order,
  showBuyer,
  onClick,
}: {
  order: ShopOrder;
  showBuyer?: boolean;
  onClick: () => void;
}) => {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const orderedOn = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' }).format(
    new Date(order.created_at)
  );
  const orderedItems = order.lines.map(lineText).join(', ');

  return (
    <Item variant="outline" className={cn('cursor-pointer', sideBar(orderTone(order)))} onClick={onClick}>
      <ItemContent>
        <ItemTitle className="w-full">
          <span className="line-clamp-2">
            {showBuyer ? (order.buyer?.displayName ?? t('shop.unknownBuyer')) : orderedItems}
          </span>
        </ItemTitle>
        <ItemDescription className="line-clamp-2">
          {showBuyer && `${orderedItems} · `}
          {orderedOn}
        </ItemDescription>
        <div className="mt-1 flex flex-wrap gap-1">
          <OrderBadges order={order} />
        </div>
      </ItemContent>
      <ItemActions className="self-start text-sm font-semibold">{money(orderTotalCents(order))}</ItemActions>
    </Item>
  );
};

export const OrderBadges = ({ order }: { order: ShopOrder }) => {
  const { t } = useTranslation();
  if (order.cancelled_at) return <Badge variant="destructive">{t('shop.status.cancelled')}</Badge>;
  return (
    <>
      <Badge variant={order.paid_at ? 'success' : 'warning'}>
        {order.paid_at ? t('shop.status.paid') : t('shop.status.unpaid')}
      </Badge>
      <Badge variant={order.handed_out_at ? 'success' : 'secondary'}>
        {order.handed_out_at ? t('shop.status.handedOut') : t('shop.status.notHandedOut')}
      </Badge>
    </>
  );
};

/** Colour of the bar at the side: orange while money is missing, blue until handed out, green when done. */
const orderTone = (order: ShopOrder): SideBarTone => {
  if (order.cancelled_at) return 'neutral';
  if (!order.paid_at) return 'warning';
  return order.handed_out_at ? 'success' : 'info';
};

/** "2× Trikot (M)" */
const lineText = (line: ShopOrderLine) => {
  const variant = line.variant_label ? ` (${line.variant_label})` : '';
  return `${line.quantity}× ${line.item_name}${variant}`;
};
