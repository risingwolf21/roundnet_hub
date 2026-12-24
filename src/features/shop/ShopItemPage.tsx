import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { FieldHint } from '@/features/events/dialogs/EventFormParts';
import { ShopItem, ShopVariant } from '@/repository/ShopRepository';
import { usePlaceShopOrder, useShopItems } from '@/tanstack/shop';
import { withProfiler } from '@sentry/react';
import { Info, PackageX, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { AxisOptions, FieldInput, QuantityField } from './ItemOptions';
import { ShopDetailFrame } from './ShopDetailFrame';
import { defaultValue1 } from './shopForm';
import { axisValues, BottomBar, ItemGallery, SizeChartLink, totalStock, useMoney } from './ShopParts';
import { useItemChoice } from './useItemChoice';

// From this stock on, the page says how many pieces are left.
const LOW_STOCK = 3;

/** /shop/items/:itemId: photos, size chart, variant choice and ordering. */
const ShopItemPage = () => {
  const { t } = useTranslation();
  const { itemId } = useParams();
  const { data: items = [], isLoading, error, refetch } = useShopItems();
  const item = items.find((candidate) => candidate.id === itemId && !candidate.archived_at && !candidate.round);

  return (
    <ShopDetailFrame
      title={item?.name ?? t('shop.title')}
      backPath="/shop"
      isLoading={isLoading}
      skeletonClassName="aspect-square"
      error={error}
      onRetry={refetch}
      notFound={{
        icon: PackageX,
        title: t('shop.item.notFound'),
        description: t('shop.item.notFoundDescription'),
      }}
    >
      {item && <ItemDetail key={item.id} item={item} />}
    </ShopDetailFrame>
  );
};

const ItemDetail = ({ item }: { item: ShopItem }) => {
  const { t } = useTranslation();
  const money = useMoney();
  const navigate = useNavigate();
  const placeOrder = usePlaceShopOrder();
  const choice = useItemChoice(item, () => ({
    value1: preselectedValue1(item),
    value2: preselectedValue2(item),
    quantity: 1,
    fields: {},
  }));
  const { variant, quantity } = choice;
  const [submitted, setSubmitted] = useState(false);

  const order = () => {
    if (!variant) return;
    setSubmitted(true);
    if (!choice.fieldsValid) return;
    placeOrder.mutate(
      { variant: variant.id, quantity, fields: choice.filledFields },
      {
        onSuccess: (orderId) => {
          toast.success(t('shop.item.ordered'));
          navigate(`/shop/orders/${orderId}`, { replace: true });
        },
      }
    );
  };

  const soldOut = totalStock(item) === 0;
  const stock = variant?.stock ?? 0;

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
          <span className="shrink-0 text-lg font-semibold">{money(choice.basePrice)}</span>
        </div>

        <SizeChartLink item={item} />

        {soldOut ? (
          <Alert variant="warning">
            <PackageX />
            <AlertDescription>{t('shop.item.soldOutHint')}</AlertDescription>
          </Alert>
        ) : (
          <>
            <VariantChoice item={item} value1={choice.value1} value2={choice.value2} onChange={choice.change} />
            {variant && <StockHint stock={stock} />}
            {item.fields.map((field) => (
              <FieldInput
                key={field.id}
                field={field}
                value={choice.fields[field.id] ?? ''}
                error={submitted ? choice.fieldErrors[field.id] : null}
                onChange={(value) => choice.changeField(field.id, value)}
              />
            ))}
            <QuantityField value={quantity} onChange={(newQuantity) => choice.change({ quantity: newQuantity })} />
            {stock > 0 && quantity > stock && <FieldHint error>{t('shop.item.notEnough', { count: stock })}</FieldHint>}
            <Alert variant="info">
              <Info />
              <AlertDescription>{t('shop.item.paymentHint')}</AlertDescription>
            </Alert>
          </>
        )}
      </div>

      {!soldOut && (
        <BottomBar>
          <Button
            size="lg"
            className="mx-auto flex w-full max-w-2xl"
            disabled={!variant || stock < quantity || placeOrder.isPending}
            onClick={order}
          >
            {placeOrder.isPending ? <Spinner /> : <ShoppingBag />}
            {variant ? t('shop.item.order', { total: money(choice.totalPrice) }) : t('shop.item.chooseVariant')}
          </Button>
        </BottomBar>
      )}
    </>
  );
};

/** The value that is chosen from the start, unless it is sold out and there are others. */
const preselectedValue1 = (item: ShopItem) => {
  const value = defaultValue1(item.variants);
  const isOnlyValue = axisValues(item).values1.length === 1;
  const inStock = item.variants.some((variant) => variant.value1 === value && variant.stock > 0);
  return isOnlyValue || inStock ? value : null;
};

const preselectedValue2 = (item: ShopItem) => {
  const { values2 } = axisValues(item);
  return values2.length === 1 ? values2[0] : null;
};

/** The options of both axes. An option is locked when it is sold out together with the choice on the other axis. */
const VariantChoice = ({
  item,
  value1,
  value2,
  onChange,
}: {
  item: ShopItem;
  value1: string | null;
  value2: string | null;
  onChange: (changes: { value1?: string; value2?: string }) => void;
}) => {
  const { values1, values2 } = axisValues(item);
  const isSoldOut = (matches: (variant: ShopVariant) => boolean) =>
    item.variants.filter(matches).every((variant) => variant.stock === 0);

  return (
    <>
      {item.axis1 && values1.length > 1 && (
        <AxisOptions
          label={item.axis1}
          options={values1}
          value={value1}
          isOut={(option) =>
            isSoldOut((variant) => variant.value1 === option && (value2 === null || variant.value2 === value2))
          }
          onChange={(value) => onChange({ value1: value })}
        />
      )}
      {item.axis2 && values2.length > 1 && (
        <AxisOptions
          label={item.axis2}
          options={values2}
          value={value2}
          isOut={(option) =>
            isSoldOut((variant) => variant.value2 === option && (value1 === null || variant.value1 === value1))
          }
          onChange={(value) => onChange({ value2: value })}
        />
      )}
    </>
  );
};

const StockHint = ({ stock }: { stock: number }) => {
  const { t } = useTranslation();
  if (stock === 0) return <FieldHint error>{t('shop.item.variantSoldOut')}</FieldHint>;
  if (stock <= LOW_STOCK) return <FieldHint>{t('shop.item.lowStock', { count: stock })}</FieldHint>;
  return null;
};

export default withProfiler(ShopItemPage);
