import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { useCurrency } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';
import { shopFileUrl, ShopItem, ShopRound } from '@/repository/ShopRepository';
import { FileText, Package } from 'lucide-react';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { roundState, unique } from './shopForm';

/** Formats cents as euros ("35,00 €"). */
export const useMoney = () => {
  const format = useCurrency();
  return (cents: number) => format(cents / 100);
};

/** List price of an item: "from" the lowest price when its variants cost different amounts. */
export const useItemPrice = () => {
  const { t } = useTranslation();
  const money = useMoney();
  return (item: ShopItem) => {
    const prices = item.variants.map((variant) => variant.price_cents ?? item.price_cents);
    if (prices.length === 0) return money(item.price_cents);
    const lowest = Math.min(...prices);
    const allTheSame = prices.every((price) => price === lowest);
    return allTheSame ? money(lowest) : t('shop.priceFrom', { price: money(lowest) });
  };
};

/** "Mo., 14. Dez., 20:00" */
export const useDeadline = () => {
  const { i18n } = useTranslation();
  return (iso: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
};

export const totalStock = (item: ShopItem) => item.variants.reduce((sum, variant) => sum + variant.stock, 0);

/** The different values of an item's two axes, e.g. its sizes and its colours. */
export const axisValues = (item: ShopItem) => ({
  values1: unique(item.variants.map((variant) => variant.value1)),
  values2: unique(item.variants.map((variant) => variant.value2)),
});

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
  if (item.images.length <= 1) {
    return <ItemPhoto item={item} className="aspect-square w-full rounded-xl sm:mx-auto sm:w-2/3" />;
  }
  return (
    <div className="-mx-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 [scrollbar-width:none]">
      {item.images.map((image, index) => (
        <img
          key={image.id}
          src={image.url}
          alt={t('shop.item.photo', { index: index + 1, count: item.images.length })}
          className="aspect-square w-[85%] shrink-0 snap-center rounded-xl bg-muted object-cover sm:w-[60%]"
        />
      ))}
    </div>
  );
};

/** Opens the size chart; nothing for an item without one. */
export const SizeChartLink = ({ item }: { item: ShopItem }) => {
  const { t } = useTranslation();
  if (!item.size_chart_path) return null;
  return (
    <a
      href={shopFileUrl(item.size_chart_path)}
      target="_blank"
      rel="noreferrer"
      className={cn(buttonVariants({ variant: 'outline' }), 'h-10 self-start px-3')}
    >
      <FileText />
      {t('shop.item.sizeChart')}
    </a>
  );
};

const ROUND_BADGE_VARIANT = { draft: 'secondary', open: 'success', closed: 'warning', arrived: 'info' } as const;

export const RoundBadge = ({ round }: { round: ShopRound }) => {
  const { t } = useTranslation();
  const state = roundState(round);
  return <Badge variant={ROUND_BADGE_VARIANT[state]}>{t(`shop.round.state.${state}`)}</Badge>;
};

/** Keeps the order button in reach at the bottom of the screen, above the tab bar. */
export const BottomBar = ({ children }: { children: ReactNode }) => (
  <div
    className="fixed inset-x-0 z-50 border-t bg-background/95 pt-3 pr-[calc(1rem+env(safe-area-inset-right))] pl-[calc(1rem+env(safe-area-inset-left))] shadow-lg backdrop-blur"
    style={{
      bottom: 'var(--tab-bar, 0px)',
      paddingBottom: 'calc(0.75rem + max(0px, env(safe-area-inset-bottom) - var(--tab-bar, 0px)))',
    }}
  >
    {children}
  </div>
);
