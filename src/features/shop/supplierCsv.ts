import type { ShopItem, ShopOrder } from '@/repository/ShopRepository';

type Headers = { item: string; buyer: string };

const cell = (value: string) => (/[;"\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

/**
 * The supplier list of a round: one row per piece, columns Artikel, the variant axes (e.g. Größe,
 * Farbe), the custom fields and the buyer's name. Semicolons and a BOM so Excel opens it directly.
 * Cancelled orders are left out.
 */
export const supplierCsv = (items: ShopItem[], orders: ShopOrder[], headers: Headers): string => {
  const byId = new Map(items.map((item) => [item.id, item]));
  const axes = [...new Set(items.flatMap((item) => [item.axis1, item.axis2].filter((x): x is string => !!x)))];
  const fields = [...new Set(items.flatMap((item) => item.fields.map((f) => f.label)))];

  const rows = orders
    .filter((order) => !order.cancelled_at)
    .flatMap((order) =>
      order.lines.flatMap((line) => {
        const item = line.item ? byId.get(line.item) : undefined;
        const variant = item?.variants.find((v) => v.id === line.variant);
        const axisValues = axes.map((axis) =>
          !variant
            ? axis === axes[0]
              ? line.variant_label
              : ''
            : axis === item?.axis1
              ? variant.value1
              : axis === item?.axis2
                ? variant.value2
                : ''
        );
        const fieldValues = fields.map((label) => line.fields.find((f) => f.label === label)?.value ?? '');
        const row = {
          sort: [line.item_name, String(variant?.position ?? 999).padStart(3, '0'), order.buyer?.displayName ?? ''],
          cells: [line.item_name, ...axisValues, ...fieldValues, order.buyer?.displayName ?? ''],
        };
        return Array.from({ length: line.quantity }, () => row);
      })
    )
    .sort((a, b) => a.sort.join('\u0000').localeCompare(b.sort.join('\u0000')));

  return (
    '﻿' +
    [[headers.item, ...axes, ...fields, headers.buyer], ...rows.map((r) => r.cells)]
      .map((r) => r.map(cell).join(';'))
      .join('\r\n') +
    '\r\n'
  );
};
