import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMoneyFormat } from './useMoneyFormat';

/** Stays at the bottom of the screen while drinks are chosen: number, price, clear and book. */
export const CartBar = ({
  count,
  price,
  isBooking,
  onClear,
  onBook,
}: {
  count: number;
  price: number;
  isBooking: boolean;
  onClear: () => void;
  onBook: () => void;
}) => {
  const { t } = useTranslation();
  const formatMoney = useMoneyFormat();
  return (
    <div
      className="fixed inset-x-0 z-50 border-t bg-background/95 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] pt-3 shadow-lg backdrop-blur"
      // Above the phone tab bar, which already covers the home indicator.
      style={{
        bottom: 'var(--tab-bar, 0px)',
        paddingBottom: 'calc(0.75rem + max(0px, env(safe-area-inset-bottom) - var(--tab-bar, 0px)))',
      }}
    >
      <div className="mx-auto flex max-w-2xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm text-muted-foreground">{t('drinks.cartCount', { count })}</div>
          <div className="text-lg font-semibold leading-tight">{formatMoney(price)}</div>
        </div>
        <Button variant="ghost" disabled={isBooking} onClick={onClear}>
          {t('drinks.clearCart')}
        </Button>
        <Button size="lg" disabled={isBooking} onClick={onBook}>
          {isBooking ? <Spinner /> : <Check />}
          {t('drinks.book')}
        </Button>
      </div>
    </div>
  );
};
