import { sideBar } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { useCurrency } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';
import type { HistoryWithPayment } from '@/repository/DrinkRepository';
import { format } from 'date-fns';
import { Pencil, Ticket } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { type EntryState, entryState } from './entryState';

const TONES = { voucher: 'info', open: 'warning', paid: 'success' } as const;

/** One booked drink with its price and whether it is paid. Unpaid ones can be edited. */
export const HistoryEntryRow = ({ entry, onEdit }: { entry: HistoryWithPayment; onEdit: () => void }) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrency();
  const state = entryState(entry);
  return (
    <Item variant="outline" className={cn('py-2', sideBar(state ? TONES[state] : 'neutral'))}>
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-sm font-bold tabular-nums">
        {entry.count}×
      </div>
      <ItemContent>
        <ItemTitle className="truncate">{entry.drink.name}</ItemTitle>
        <ItemDescription className="flex flex-wrap items-center gap-1.5">
          <span>{format(new Date(entry.created_at ?? ''), 'HH:mm')}</span>
          <StateBadge state={state} />
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <span className="text-sm font-semibold tabular-nums">
          {state === 'voucher' ? t('drinks.history.free') : formatCurrency(entry.amount)}
        </span>
        {state === 'open' && (
          <Button variant="outline" size="icon-lg" aria-label={t('drinks.editDrink')} onClick={onEdit}>
            <Pencil />
          </Button>
        )}
      </ItemActions>
    </Item>
  );
};

const StateBadge = ({ state }: { state: EntryState }) => {
  const { t } = useTranslation();
  if (!state) return null;
  return (
    <Badge variant={TONES[state]}>
      {state === 'voucher' && <Ticket />}
      {t(`drinks.history.${state}`)}
    </Badge>
  );
};
