import { ListSectionHeader } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { ShopItem, ShopOrder, ShopOrderLine, ShopRound } from '@/repository/ShopRepository';
import { orderTotalCents } from '@/tanstack/shop';
import { ClipboardList, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMoney } from '../ShopParts';
import { supplierCsv } from '../supplierCsv';

/** How many pieces of each variant were ordered in total, and the list for the supplier. */
export const RoundSummary = ({
  round,
  items,
  orders,
}: {
  round: ShopRound;
  items: ShopItem[];
  orders: ShopOrder[];
}) => {
  const { t } = useTranslation();
  const money = useMoney();

  const activeOrders = orders.filter((order) => !order.cancelled_at);
  const lines = activeOrders.flatMap((order) => order.lines);
  const pieces = lines.reduce((sum, line) => sum + line.quantity, 0);
  const totalCents = activeOrders.reduce((sum, order) => sum + orderTotalCents(order), 0);

  const downloadCsv = () => {
    const csv = supplierCsv(items, orders, { item: t('shop.rounds.csvItem'), buyer: t('shop.rounds.csvBuyer') });
    const fileName = `${round.name.replace(CHARACTERS_NOT_ALLOWED_IN_FILE_NAMES, '_')}.csv`;
    downloadFile(fileName, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  };

  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader icon={<ClipboardList />} title={t('shop.rounds.summary')} />
      <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('shop.rounds.noOrders')}</p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {countPieces(lines).map(([label, count]) => (
              <li key={label} className="flex items-center justify-between gap-3 py-1.5">
                <span className="min-w-0 truncate">{label}</span>
                <span className="shrink-0 font-semibold">{count}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted-foreground">
          {t('shop.rounds.totals', { pieces, count: activeOrders.length, total: money(totalCents) })}
        </p>
        <Button variant="outline" className="self-start" disabled={pieces === 0} onClick={downloadCsv}>
          <Download />
          {t('shop.rounds.csv')}
        </Button>
      </div>
    </section>
  );
};

/** Pieces per item and variant, sorted by name: [["Trikot · M", 3], …]. */
const countPieces = (lines: ShopOrderLine[]) => {
  const counts = new Map<string, number>();
  for (const line of lines) {
    const label = [line.item_name, line.variant_label].filter(Boolean).join(' · ');
    counts.set(label, (counts.get(label) ?? 0) + line.quantity);
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b));
};

const CHARACTERS_NOT_ALLOWED_IN_FILE_NAMES = /[\\/:*?"<>|]/g;

const downloadFile = (fileName: string, content: Blob) => {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};
