import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Has } from '@/hooks/useGrants';
import { cn } from '@/lib/utils';
import { Image, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useMoneyFormat } from './useMoneyFormat';

/** A drink with its price. `children` are the buttons at the right: DrinkCounterButtons or DrinkEditButtons. */
export const DrinkRow = ({ drink, count, children }: { drink: Drink; count: number; children: ReactNode }) => {
  const { t } = useTranslation();
  const formatMoney = useMoneyFormat();
  return (
    <Item
      variant="outline"
      className={cn(count > 0 && 'border-primary/40 bg-primary/5', !drink.active && 'opacity-70')}
    >
      <ItemMedia>
        <Avatar className="size-12">
          <AvatarImage src={drink.imageUrl ?? undefined} />
          <AvatarFallback>
            <Image className="text-muted-foreground/50" />
          </AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{drink.name}</ItemTitle>
        <ItemDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-foreground">{formatMoney(drink.price ?? 0)}</span>
          <Has perm="drinks.edit">
            {!drink.active && <Badge variant="warning">{t('drinks.inactive')}</Badge>}
            {drink.stock !== null && drink.stock > 0 && (
              <Badge variant="outline">{t('drinks.stock', { count: drink.stock })}</Badge>
            )}
          </Has>
        </ItemDescription>
      </ItemContent>
      <ItemActions>{children}</ItemActions>
    </Item>
  );
};

export const DrinkCounterButtons = ({
  count,
  onAdd,
  onRemove,
}: {
  count: number;
  onAdd: () => void;
  onRemove: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-row items-center gap-2">
      {count > 0 && (
        <>
          <Button
            variant="outline"
            size="icon-lg"
            className="size-10"
            aria-label={t('drinks.remove')}
            onClick={onRemove}
          >
            <Minus className="size-4" />
          </Button>
          <span className="w-6 text-center text-xl font-semibold tabular-nums">{count}</span>
        </>
      )}
      <Button
        variant={count > 0 ? 'default' : 'outline'}
        size="icon-lg"
        className="size-10"
        aria-label={t('drinks.add')}
        onClick={onAdd}
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
};

export const DrinkEditButtons = ({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-row items-center gap-2">
      <Button
        variant="outline"
        size="icon-lg"
        className="size-10"
        aria-label={t('drinks.editDrink')}
        onClick={(event) => {
          event.currentTarget.blur();
          onEdit();
        }}
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        variant="destructive"
        size="icon-lg"
        className="size-10"
        aria-label={t('common.delete')}
        onClick={onDelete}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
};
