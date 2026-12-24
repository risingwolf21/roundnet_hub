import { ListSectionHeader } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { useCurrency } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';
import type { usePaymentHistory } from '@/tanstack/drinks';
import { Ticket } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

type HistoryEntry = NonNullable<ReturnType<typeof usePaymentHistory>['data']>[number];

/** The drinks to pay, with one line per drink. */
export const PaidDrinks = ({ entries, count }: { entries: HistoryEntry[]; count: number }) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrency();
  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader title={t('drinks.pay.items')} count={count} className="px-0 pt-1" />
      {linePerDrink(entries).map((line) => (
        <DrinkLine
          key={line.id}
          count={line.count}
          countClassName="bg-muted"
          name={line.name}
          description={formatCurrency(line.price)}
          total={<span className="text-sm font-semibold tabular-nums">{formatCurrency(line.total)}</span>}
        />
      ))}
    </section>
  );
};

/** Drinks paid with a voucher: listed, but free. */
export const VoucherDrinks = ({ entries }: { entries: HistoryEntry[] }) => {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader title={t('drinks.pay.vouchers')} className="px-0 pt-1" />
      {entries.map((entry) => (
        <DrinkLine
          key={entry.id}
          count={entry.count}
          countClassName="bg-info/10"
          name={entry.drink?.name}
          description={
            <Badge variant="info">
              <Ticket />
              {t('drinks.history.voucher')}
            </Badge>
          }
          total={<span className="text-sm text-muted-foreground tabular-nums">{t('drinks.history.free')}</span>}
        />
      ))}
    </section>
  );
};

function linePerDrink(entries: HistoryEntry[]) {
  const byDrink = new Map<string, { id: string; name: string; price: number; count: number; total: number }>();
  for (const { id: entryId, drink, count, amount } of entries) {
    const id = String(drink?.id ?? entryId);
    const line = byDrink.get(id) ?? { id, name: drink?.name ?? '', price: drink?.price ?? 0, count: 0, total: 0 };
    line.count += count ?? 0;
    line.total += amount ?? 0;
    byDrink.set(id, line);
  }
  return [...byDrink.values()];
}

type DrinkLineProps = {
  count: number | null;
  countClassName: string;
  name?: string | null;
  description: ReactNode;
  total: ReactNode;
};

const DrinkLine = ({ count, countClassName, name, description, total }: DrinkLineProps) => (
  <Item variant="outline" className="py-2">
    <div
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold tabular-nums',
        countClassName
      )}
    >
      {count}×
    </div>
    <ItemContent>
      <ItemTitle className="truncate">{name}</ItemTitle>
      <ItemDescription>{description}</ItemDescription>
    </ItemContent>
    <ItemActions>{total}</ItemActions>
  </Item>
);
