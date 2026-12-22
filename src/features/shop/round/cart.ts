import { ShopCartLine, ShopItem, ShopOrder } from '@/repository/ShopRepository';
import { unitPrice } from '../shopForm';

/** The order as a cart, so that it can be changed. Pieces whose variant was deleted since are left out. */
export const cartFromOrder = (order: ShopOrder | undefined): ShopCartLine[] => {
  if (!order) return [];
  return order.lines.flatMap(({ variant, quantity, fields }) =>
    variant ? [{ variant, quantity, fields: Object.fromEntries(fields.map(({ field, value }) => [field, value])) }] : []
  );
};

/** The item and variant of a cart line, and what the line costs. */
export const resolveLine = (line: ShopCartLine, items: ShopItem[]) => {
  const isVariantOfLine = (variant: { id: string }) => variant.id === line.variant;
  const item = items.find((candidate) => candidate.variants.some(isVariantOfLine));
  const variant = item?.variants.find(isVariantOfLine);
  return { item, variant, price: item ? line.quantity * unitPrice(item, variant, line.fields) : 0 };
};
