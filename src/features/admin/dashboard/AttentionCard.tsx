import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CircleCheck, Euro, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAdminAttention } from '../useAdminAttention';
import { AttentionRow } from './DashboardRows';

/** Open payments and join requests, or that nothing is waiting. */
export const AttentionCard = () => (
  <Card className="gap-0 divide-y overflow-hidden py-0">
    <AttentionContent />
  </Card>
);

const AttentionContent = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isLoading, payments, paymentList, joinRequests } = useAdminAttention();

  if (isLoading) {
    return (
      <div className="p-4">
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }
  if (payments === 0 && joinRequests === 0) return <AllCaughtUp />;
  return (
    <>
      {payments > 0 && (
        <AttentionRow
          icon={Euro}
          title={t('admin.dashboard.pendingPayments')}
          description={t('admin.dashboard.total', { amount: openAmount(paymentList).toFixed(2) })}
          count={payments}
          onClick={() => navigate('/admin/drinks/payments')}
        />
      )}
      {joinRequests > 0 && (
        <AttentionRow
          icon={Users}
          title={t('admin.dashboard.joinRequests')}
          description={t('admin.dashboard.joinRequestsDesc')}
          count={joinRequests}
          onClick={() => navigate('/groups')}
        />
      )}
    </>
  );
};

const AllCaughtUp = () => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <CircleCheck className="size-5 shrink-0 text-success" />
      <div>
        <div className="text-sm font-medium">{t('admin.dashboard.allCaughtUp')}</div>
        <div className="text-xs text-muted-foreground">{t('admin.dashboard.allCaughtUpDesc')}</div>
      </div>
    </div>
  );
};

type Payment = ReturnType<typeof useAdminAttention>['paymentList'][number];

/** What all open payments cost together. */
const openAmount = (payments: Payment[]) => {
  // The query loads the price of each drink, but the generated type does not know it.
  const drinks = payments.flatMap((payment) => payment.history) as unknown as { amount?: number | null }[];
  return drinks.reduce((sum, drink) => sum + (drink.amount ?? 0), 0);
};
