import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { useCurrency } from '@/hooks/useCurrency';
import { usePaymentHistory } from '@/tanstack/drinks';
import { CircleCheck, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';
import { PaidDrinks, VoucherDrinks } from './pay/OpenDrinks';
import { PaymentCard } from './pay/PaymentCard';

const PayDrinksScreen = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const formatCurrency = useCurrency();
  const { data: history = [], refetch, isLoading, error } = usePaymentHistory(user.id);

  const paidEntries = history.filter((entry) => !entry.voucher);
  const voucherEntries = history.filter((entry) => entry.voucher);
  const amountToPay = paidEntries.reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
  const drinkCount = paidEntries.reduce((sum, entry) => sum + (entry.count ?? 0), 0);

  const content = () => {
    if (isLoading) return <ListSkeleton rows={4} />;
    if (error) {
      return (
        <ListError
          title={t('drinks.pay.loadError')}
          description={error.message}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => refetch()}
        />
      );
    }
    return (
      <>
        {amountToPay > 0 ? <AmountDue amount={amountToPay} drinkCount={drinkCount} /> : <NothingToPay />}
        {amountToPay > 0 && <PaymentCard amount={amountToPay} />}
        {paidEntries.length > 0 && <PaidDrinks entries={paidEntries} count={drinkCount} />}
        {voucherEntries.length > 0 && <VoucherDrinks entries={voucherEntries} />}
        {amountToPay > 0 && (
          <div className="flex justify-between px-2 pt-1 text-base font-bold">
            <span>{t('drinks.pay.totalCost')}</span>
            <span className="tabular-nums">{formatCurrency(amountToPay)}</span>
          </div>
        )}
      </>
    );
  };

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('drinks.pay.title')} user={user} />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">{content()}</div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default PayDrinksScreen;

const AmountDue = ({ amount, drinkCount }: { amount: number; drinkCount: number }) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrency();
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border border-warning/40 bg-warning/10 p-5 text-center">
      <Wallet className="size-6 text-warning" />
      <div className="text-sm text-muted-foreground">{t('drinks.pay.amountDue')}</div>
      <div className="text-4xl font-bold tabular-nums">{formatCurrency(amount)}</div>
      <div className="text-xs text-muted-foreground">{t('drinks.pay.itemCount', { count: drinkCount })}</div>
    </div>
  );
};

const NothingToPay = () => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border border-success/40 bg-success/10 p-5 text-center">
      <CircleCheck className="size-8 text-success" />
      <div className="text-lg font-semibold">{t('drinks.pay.nothingToPay')}</div>
      <div className="text-sm text-muted-foreground">{t('drinks.pay.nothingToPayDescription')}</div>
    </div>
  );
};
