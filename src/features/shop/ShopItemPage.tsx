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
import { AxisOptions, FieldInput, ItemGallery, useMoney } from './ShopParts';
import { defaultValue1, fieldError, unitPrice } from './shopForm';

const LOW_STOCK = 3;

const unique = (values: string[]) => [...new Set(values)];

const ItemDetail = ({ item }: { item: ShopItem }) => {
  const { t } = useTranslation();
  const money = useMoney();
  const navigate = useNavigate();
  const placeOrder = usePlaceShopOrder();

  const values1 = unique(item.variants.map((v) => v.value1));
  const values2 = unique(item.variants.map((v) => v.value2));
  // A single option is chosen from the start.
  const [value1, setValue1] = useState<string | null>(() => {
    // Among several values, a sold-out one is not preselected.
    const v = defaultValue1(item.variants);
    return values1.length > 1 && !item.variants.some((x) => x.value1 === v && x.stock > 0) ? null : v;
  });
  const [value2, setValue2] = useState<string | null>(values2.length === 1 ? values2[0] : null);
  const [quantity, setQuantity] = useState(1);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const variant: ShopVariant | undefined = item.variants.find((v) => v.value1 === value1 && v.value2 === value2);
  // Prices are set per value of the first axis, so the price shows as soon as that is chosen.
  const priced = variant ?? item.variants.find((v) => v.value1 === value1);
  const stockWhere = (match: (v: ShopVariant) => boolean) =>
    item.variants.filter(match).reduce((sum, v) => sum + v.stock, 0);
  const soldOut = stockWhere(() => true) === 0;
  const stock = variant?.stock ?? 0;
  const canOrder = !!variant && stock >= quantity;
  const errors = Object.fromEntries(item.fields.map((f) => [f.id, fieldError(f, fields[f.id])]));
  const fieldsValid = Object.values(errors).every((e) => e === null);

  const order = () => {
    if (!variant) return;
    setSubmitted(true);
    if (!fieldsValid) return;
    const values = Object.fromEntries(
      item.fields.flatMap((f) => (fields[f.id]?.trim() ? [[f.id, fields[f.id].trim()]] : []))
    );
    placeOrder.mutate(
      { variant: variant.id, quantity, fields: values },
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
      <div
        className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-3"
        style={{ paddingBottom: 'calc(6.5rem + env(safe-area-inset-bottom))' }}
      >
        <ItemGallery item={item} />

        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold leading-tight">{item.name}</h1>
            {item.description && (
              <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{item.description}</p>
            )}
          </div>
          <span className="shrink-0 text-lg font-semibold">{money(unitPrice(item, priced, {}))}</span>
        </div>

        {item.size_chart_path && (
          <a
            href={shopFileUrl(item.size_chart_path)}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: 'outline' }), 'h-10 self-start px-3')}
          >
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
                isOut={(option) =>
                  stockWhere((v) => v.value1 === option && (value2 === null || v.value2 === value2)) === 0
                }
                onChange={setValue1}
              />
            )}
            {item.axis2 && values2.length > 1 && (
              <AxisOptions
                label={item.axis2}
                options={values2}
                value={value2}
                isOut={(option) =>
                  stockWhere((v) => v.value2 === option && (value1 === null || v.value1 === value1)) === 0
                }
                onChange={setValue2}
              />
            )}
            {variant && stock === 0 && <FieldHint error>{t('shop.item.variantSoldOut')}</FieldHint>}
            {variant && stock > 0 && stock <= LOW_STOCK && (
              <FieldHint>{t('shop.item.lowStock', { count: stock })}</FieldHint>
            )}

            {item.fields.map((field) => (
              <FieldInput
                key={field.id}
                field={field}
                value={fields[field.id] ?? ''}
                error={submitted ? errors[field.id] : null}
                onChange={(value) => setFields((prev) => ({ ...prev, [field.id]: value }))}
              />
            ))}

            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{t('shop.item.quantity')}</p>
              <Stepper
                label={t('shop.item.quantity')}
                min={1}
                value={quantity}
                onChange={(value) => setQuantity(Math.min(Math.max(1, value), 99))}
              />
            </div>
            {variant && quantity > stock && stock > 0 && (
              <FieldHint error>{t('shop.item.notEnough', { count: stock })}</FieldHint>
            )}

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
          style={{
            bottom: 'var(--tab-bar, 0px)',
            paddingBottom: 'calc(0.75rem + max(0px, env(safe-area-inset-bottom) - var(--tab-bar, 0px)))',
          }}
        >
          <Button
            size="lg"
            className="mx-auto flex w-full max-w-2xl"
            disabled={!canOrder || placeOrder.isPending}
            onClick={order}
          >
            {placeOrder.isPending ? <Spinner /> : <ShoppingBag />}
            {variant
              ? t('shop.item.order', { total: money(unitPrice(item, priced, fields) * quantity) })
              : t('shop.item.chooseVariant')}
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
  const item = items?.find((x) => x.id === itemId && !x.archived_at && !x.round);

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={item?.name ?? t('shop.title')}
        primaryAction="back"
        navigateBackPath="/shop"
        user={user}
      />
      {isLoading && (
        <div className="mx-auto flex max-w-2xl flex-col gap-3 p-3">
          <Skeleton className="aspect-square w-full rounded-xl" />
        </div>
      )}
      {!isLoading && error && (
        <div className="p-3">
          <ListError
            title={t('shop.loadError')}
            description={error.message}
            retryLabel={t('challenge.list.retry')}
            onRetry={() => refetch()}
          />
        </div>
      )}
      {!isLoading && !error && !item && (
        <Empty className="mt-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PackageX />
            </EmptyMedia>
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
