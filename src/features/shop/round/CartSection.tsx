import { ListSectionHeader } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { ShopCartLine, ShopItem } from '@/repository/ShopRepository';
import { ShoppingCart, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMoney } from '../ShopParts';
import { resolveLine } from './cart';

/** What the member ordered or is about to order. Read-only once the order is paid or handed out. */
export const CartSection = ({
  cart,
  items,
  readOnly,
  onEditLine,
  onRemoveLine,
}: {
  cart: ShopCartLine[];
  items: ShopItem[];
  readOnly: boolean;
  onEditLine: (item: ShopItem, index: number) => void;
  onRemoveLine: (index: number) => void;
}) => {
  const { t } = useTranslation();

  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader icon={<ShoppingCart />} title={t('shop.round.cart')} count={cart.length} />
      {cart.length === 0 && <p className="px-1 text-sm text-muted-foreground">{t('shop.round.cartEmpty')}</p>}
      {cart.map((line, index) => (
        <CartLine
          key={index}
          line={line}
          items={items}
          readOnly={readOnly}
          onEdit={(item) => onEditLine(item, index)}
          onRemove={() => onRemoveLine(index)}
        />
      ))}
      {readOnly && <p className="px-1 text-xs text-muted-foreground">{t('shop.round.lockedHint')}</p>}
    </section>
  );
};

const CartLine = ({
  line,
  items,
  readOnly,
  onEdit,
  onRemove,
}: {
  line: ShopCartLine;
  items: ShopItem[];
  readOnly: boolean;
  onEdit: (item: ShopItem) => void;
  onRemove: () => void;
}) => {
  const { t } = useTranslation();
  const money = useMoney();
  const { item, variant, price } = resolveLine(line, items);

  // "Kurz · M · Name: Karl"
  const filledFields = (item?.fields ?? [])
    .filter((field) => line.fields[field.id])
    .map((field) => `${field.label}: ${line.fields[field.id]}`);
  const details = [variant?.value1, variant?.value2, ...filledFields].filter(Boolean).join(' · ');

  return (
    <Item
      variant="outline"
      className={readOnly ? undefined : 'cursor-pointer'}
      onClick={() => !readOnly && item && onEdit(item)}
    >
      <ItemContent>
        <ItemTitle className="w-full">
          <span className="truncate">
            {line.quantity}× {item?.name ?? '?'}
          </span>
        </ItemTitle>
        {details && <ItemDescription className="line-clamp-2">{details}</ItemDescription>}
      </ItemContent>
      <ItemActions className="gap-1">
        <span className="text-sm font-semibold">{money(price)}</span>
        {!readOnly && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('shop.round.removeLine', { name: item?.name ?? '' })}
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
          >
            <X />
          </Button>
        )}
      </ItemActions>
    </Item>
  );
};
