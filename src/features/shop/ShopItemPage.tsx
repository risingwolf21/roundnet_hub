import { ListError } from '@/components/list/ListParts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useGrants } from '@/features/auth/GrantsContext';
import { FieldHint, Stepper } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { shopFileUrl, ShopItem, ShopVariant } from '@/repository/ShopRepository';
import { usePlaceShopOrder, useShopItems } from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { FileText, Info, PackageX, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ItemPhoto, useMoney } from './ShopParts';

const LOW_STOCK = 3;

const unique = (values: string[]) => [...new Set(values)];

/** Visible options of one variant axis; options without stock (for the other choice) are struck through. */
const AxisOptions = ({
  label,
  options,
  value,
  isOut,
  onChange,
}: {
  label: string;
  options: string[];
  value: string | null;
  isOut: (option: string) => boolean;
  onChange: (value: string) => void;
}) => (
  <div className="flex flex-col gap-2">
    <p className="text-sm font-medium">{label}</p>
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const out = isOut(option);
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            disabled={out}
            onClick={() => onChange(option)}
            className={cn(
              'h-10 min-w-12 rounded-lg border px-3 text-sm font-medium',
              value === option ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
              out && 'text-muted-foreground line-through opacity-60'
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  </div>
);

const ItemDetail = ({ item }: { item: ShopItem }) => {
  const { t } = useTranslation();
  const money = useMoney();
  const navigate = useNavigate();
  const placeOrder = usePlaceShopOrder();

  const values1 = unique(item.variants.map((v) => v.value1));
  const values2 = unique(item.variants.map((v) => v.value2));
  // A single option is chosen from the start.
  const [value1, setValue1] = useState<string | null>(values1.length === 1 ? values1[0] : null);
  const [value2, setValue2] = useState<string | null>(values2.length === 1 ? values2[0] : null);
  const [quantity, setQuantity] = useState(1);

  const variant: ShopVariant | undefined = item.variants.find((v) => v.value1 === value1 && v.value2 === value2);
  const stockWhere = (match: (v: ShopVariant) => boolean) => item.variants.filter(match).reduce((sum, v) => sum + v.stock, 0);
  const soldOut = stockWhere(() => true) === 0;
  const stock = variant?.stock ?? 0;
  const canOrder = !!variant && stock >= quantity;

  const order = () => {
    if (!variant) return;
    placeOrder.mutate(
      { variant: variant.id, quantity },
      {
        onSuccess: (id) => {
          toast.success(t('shop.item.ordered'));
          navigate(`/shop/orders/${id}`, { replace: true });
        },
      }
    );
  };

  return (
    <>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-3" style={{ paddingBottom: 'calc(6.5rem + env(safe-area-inset-bottom))' }}>
        {item.images.length > 1 ? (
          <div className="-mx-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 [scrollbar-width:none]">
            {item.images.map((image, i) => (
              <img
                key={image.id}
                src={image.url}
                alt={t('shop.item.photo', { index: i + 1, count: item.images.length })}
                className="aspect-square w-[85%] shrink-0 snap-center rounded-xl bg-muted object-cover sm:w-[60%]"
              />
            ))}
          </div>
        ) : (
          <ItemPhoto item={item} className="aspect-square w-full rounded-xl sm:mx-auto sm:w-2/3" />
        )}

        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold leading-tight">{item.name}</h1>
            {item.description && <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{item.description}</p>}
          </div>
          <span className="shrink-0 text-lg font-semibold">{money(item.price_cents)}</span>
        </div>

        {item.size_chart_path && (
          <a href={shopFileUrl(item.size_chart_path)} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: 'outline' }), 'h-10 self-start px-3')}>
            <FileText />
            {t('shop.item.sizeChart')}
          </a>
        )}

        {soldOut ? (
          <Alert variant="warning">
            <PackageX />
            <AlertDescription>{t('shop.item.soldOutHint')}</AlertDescription>
          </Alert>
        ) : (
          <>
            {item.axis1 && values1.length > 1 && (
              <AxisOptions
                label={item.axis1}
                options={values1}
                value={value1}
                isOut={(option) => stockWhere((v) => v.value1 === option && (value2 === null || v.value2 === value2)) === 0}
                onChange={setValue1}
              />
            )}
            {item.axis2 && values2.length > 1 && (
              <AxisOptions
                label={item.axis2}
                options={values2}
                value={value2}
                isOut={(option) => stockWhere((v) => v.value2 === option && (value1 === null || v.value1 === value1)) === 0}
                onChange={setValue2}
              />
            )}
            {variant && stock === 0 && <FieldHint error>{t('shop.item.variantSoldOut')}</FieldHint>}
            {variant && stock > 0 && stock <= LOW_STOCK && <FieldHint>{t('shop.item.lowStock', { count: stock })}</FieldHint>}

            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{t('shop.item.quantity')}</p>
              <Stepper label={t('shop.item.quantity')} min={1} value={quantity} onChange={(value) => setQuantity(Math.min(Math.max(1, value), 99))} />
            </div>
            {variant && quantity > stock && stock > 0 && <FieldHint error>{t('shop.item.notEnough', { count: stock })}</FieldHint>}

            <Alert variant="info">
              <Info />
              <AlertDescription>{t('shop.item.paymentHint')}</AlertDescription>
            </Alert>
          </>
        )}
      </div>

      {!soldOut && (
        <div
          className="fixed inset-x-0 z-50 border-t bg-background/95 pt-3 pr-[calc(1rem+env(safe-area-inset-right))] pl-[calc(1rem+env(safe-area-inset-left))] shadow-lg backdrop-blur"
          style={{ bottom: 'var(--tab-bar, 0px)', paddingBottom: 'calc(0.75rem + max(0px, env(safe-area-inset-bottom) - var(--tab-bar, 0px)))' }}
        >
          <Button size="lg" className="mx-auto flex w-full max-w-2xl" disabled={!canOrder || placeOrder.isPending} onClick={order}>
            {placeOrder.isPending ? <Spinner /> : <ShoppingBag />}
            {variant ? t('shop.item.order', { total: money(item.price_cents * quantity) }) : t('shop.item.chooseVariant')}
          </Button>
        </div>
      )}
    </>
  );
};

/** /shop/items/:itemId: photos, size chart, variant choice and ordering. */
const ShopItemPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { itemId } = useParams();
  const { data: items, isLoading, error, refetch } = useShopItems();
  const item = items?.find((x) => x.id === itemId && !x.archived_at);

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={item?.name ?? t('shop.title')} primaryAction="back" navigateBackPath="/shop" user={user} />
      {isLoading && (
        <div className="mx-auto flex max-w-2xl flex-col gap-3 p-3">
          <Skeleton className="aspect-square w-full rounded-xl" />
        </div>
      )}
      {!isLoading && error && (
        <div className="p-3">
          <ListError title={t('shop.loadError')} description={error.message} retryLabel={t('challenge.list.retry')} onRetry={() => refetch()} />
        </div>
      )}
      {!isLoading && !error && !item && (
        <Empty className="mt-12">
          <EmptyHeader>
            <EmptyMedia variant="icon"><PackageX /></EmptyMedia>
            <EmptyTitle>{t('shop.item.notFound')}</EmptyTitle>
            <EmptyDescription>{t('shop.item.notFoundDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {item && <ItemDetail key={item.id} item={item} />}
    </div>
  );
};

export default withProfiler(ShopItemPage);
