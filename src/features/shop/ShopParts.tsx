import { sideBar, SideBarTone } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { useCurrency } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';
import { ShopItem, ShopOrder, ShopOrderLine, ShopRound } from '@/repository/ShopRepository';
import { orderTotalCents } from '@/tanstack/shop';
import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { roundState } from './shopForm';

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

/** All photos of an item: swipeable when there are several, otherwise one large photo. */
export const ItemGallery = ({ item }: { item: ShopItem }) => {
  const { t } = useTranslation();
  return item.images.length > 1 ? (
    <div className="-mx-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 [scrollbar-width:none]">
      {item.images.map((image, i) => (
        <img
          key={image.id}
          src={image.url}
          alt={t('shop.item.photo', { index: i + 1, count: item.images.length })}
          className="aspect-square w-[85%] shrink-0 snap-center rounded-xl bg-muted object-cover sm:w-[60%]"
        />
      ))}
    </div>
  ) : (
    <ItemPhoto item={item} className="aspect-square w-full rounded-xl sm:mx-auto sm:w-2/3" />
  );
};

/** "Name: Karl · Nummer: 7" */
export const lineFieldsText = (line: ShopOrderLine) => line.fields.map((f) => `${f.label}: ${f.value}`).join(' · ');

export const RoundBadge = ({ round }: { round: ShopRound }) => {
  const { t } = useTranslation();
  const state = roundState(round);
  const variant = state === 'open' ? 'success' : state === 'draft' ? 'secondary' : state === 'closed' ? 'warning' : 'info';
  return <Badge variant={variant}>{t(`shop.round.state.${state}`)}</Badge>;
};

/** "Mo., 14. Dez., 20:00" */
export const useDeadline = () => {
  const { i18n } = useTranslation();
  return (iso: string) => new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
};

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

/** Options of one variant axis (or choice field); options without stock (for the other choice) are struck through. */
export const AxisOptions = ({
  label,
  options,
  value,
  isOut,
  onChange,
}: {
  label: string;
  options: string[];
  value: string | null;
  isOut?: (option: string) => boolean;
  onChange: (value: string) => void;
}) => (
  <div className="flex flex-col gap-2">
    <p className="text-sm font-medium">{label}</p>
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const out = isOut?.(option) ?? false;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            disabled={out}
            onClick={() => onChange(option)}
            className={cn(
              'h-10 min-w-12 rounded-lg border px-3 text-sm font-medium',
              value === option ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
              out && 'text-muted-foreground line-through opacity-60'
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  </div>
);
