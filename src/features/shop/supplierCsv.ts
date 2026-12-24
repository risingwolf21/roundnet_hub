import type { ShopItem, ShopOrder, ShopOrderLine, ShopVariant } from '@/repository/ShopRepository';
import { unique } from './shopForm';

type Headers = { item: string; buyer: string };

// Makes Excel read the file as UTF-8, so umlauts are right.
const BYTE_ORDER_MARK = '\uFEFF';

/**
 * The supplier list of a round: one row per piece, columns Artikel, the variant axes (e.g. Größe,
 * Farbe), the custom fields and the buyer's name. Separated by semicolons so Excel opens it directly.
 * Cancelled orders are left out.
 */
export const supplierCsv = (items: ShopItem[], orders: ShopOrder[], headers: Headers): string => {
  const axes = unique(items.flatMap((item) => [item.axis1, item.axis2]).filter((axis) => axis !== null));
  const fieldLabels = unique(items.flatMap((item) => item.fields.map((field) => field.label)));

  const toRow = (line: ShopOrderLine, buyer: string) => {
    const item = items.find((candidate) => candidate.id === line.item);
    const variant = item?.variants.find((candidate) => candidate.id === line.variant);
    const cells = [
      line.item_name,
      ...axes.map((axis, index) => {
        if (item && variant) return axisValue(item, variant, axis);
        // The item or variant was deleted since: its saved label goes into the first column.
        return index === 0 ? line.variant_label : '';
      }),
      ...fieldLabels.map((label) => line.fields.find((field) => field.label === label)?.value ?? ''),
      buyer,
    ];
    // By item, then variant in the item's own order (deleted ones last), then buyer.
    const position = String(variant?.position ?? 999).padStart(3, '0');
    return { cells, sortKey: [line.item_name, position, buyer].join('\u0000') };
  };

  const rows = orders
    .filter((order) => !order.cancelled_at)
    .flatMap((order) =>
      order.lines.flatMap((line) => {
        const row = toRow(line, order.buyer?.displayName ?? '');
        return Array.from({ length: line.quantity }, () => row);
      })
    )
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((row) => row.cells);

  const table = [[headers.item, ...axes, ...fieldLabels, headers.buyer], ...rows];
  return BYTE_ORDER_MARK + table.map((cells) => cells.map(quoteCell).join(';') + '\r\n').join('');
};

const axisValue = (item: ShopItem, variant: ShopVariant, axis: string) => {
  if (axis === item.axis1) return variant.value1;
  if (axis === item.axis2) return variant.value2;
  return '';
};

/** Cells with a separator, quote or line break must be quoted. */
const quoteCell = (value: string) => (/[;"\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
