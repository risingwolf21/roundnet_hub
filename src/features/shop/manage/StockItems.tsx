import { ListSectionHeader, sideBar, SideBarTone } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import { ShopItem } from '@/repository/ShopRepository';
import { Archive, Package, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ItemPhoto, totalStock, useItemPrice } from '../ShopParts';

/** The stock items with what is left of them, archived ones last. `onOpen` without an item creates one. */
export const StockItems = ({ items, onOpen }: { items: ShopItem[]; onOpen: (item?: ShopItem) => void }) => {
  const { t } = useTranslation();
  const currentItems = items.filter((item) => !item.archived_at);
  const archivedItems = items.filter((item) => item.archived_at);

  return (
    <>
      {currentItems.length === 0 && (
        <Empty className="mt-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Package />
            </EmptyMedia>
            <EmptyTitle>{t('shop.manage.noItems')}</EmptyTitle>
            <EmptyDescription>{t('shop.manage.noItemsDescription')}</EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => onOpen()}>
            <Plus />
            {t('shop.manage.addItem')}
          </Button>
        </Empty>
      )}
      {currentItems.map((item) => (
        <StockRow key={item.id} item={item} onClick={() => onOpen(item)} />
      ))}
      {archivedItems.length > 0 && (
        <section className="mt-2 flex flex-col gap-2">
          <ListSectionHeader icon={<Archive />} title={t('shop.manage.archived')} count={archivedItems.length} />
          {archivedItems.map((item) => (
            <StockRow key={item.id} item={item} onClick={() => onOpen(item)} />
          ))}
        </section>
      )}
    </>
  );
};

const StockRow = ({ item, onClick }: { item: ShopItem; onClick: () => void }) => {
  const { t } = useTranslation();
  const itemPrice = useItemPrice();
  const stock = totalStock(item);

  return (
    <Item variant="outline" className={cn('cursor-pointer', sideBar(stockTone(item)))} onClick={onClick}>
      <ItemMedia>
        <ItemPhoto item={item} className="size-12 rounded-md" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="w-full">
          <span className="truncate">{item.name}</span>
        </ItemTitle>
        <ItemDescription>
          {itemPrice(item)} · {t('shop.manage.inStock', { count: stock })}
        </ItemDescription>
      </ItemContent>
      <StockWarning item={item} />
    </Item>
  );
};

const countEmptyVariants = (item: ShopItem) => item.variants.filter((variant) => variant.stock === 0).length;

const stockTone = (item: ShopItem): SideBarTone => {
  // Nobody can order an archived item, so its stock doesn't matter.
  if (item.archived_at) return 'neutral';
  if (totalStock(item) === 0) return 'error';
  return countEmptyVariants(item) > 0 ? 'warning' : 'neutral';
};

const StockWarning = ({ item }: { item: ShopItem }) => {
  const { t } = useTranslation();
  const tone = stockTone(item);
  if (tone === 'neutral') return null;
  return (
    <ItemActions>
      {tone === 'error' ? (
        <Badge variant="error">{t('shop.soldOut')}</Badge>
      ) : (
        <Badge variant="warning">{t('shop.manage.emptyVariants', { count: countEmptyVariants(item) })}</Badge>
      )}
    </ItemActions>
  );
};
