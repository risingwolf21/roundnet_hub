import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DialogProps } from '@/contexts/DialogsProvider';
import { FieldHint } from '@/features/events/dialogs/EventFormParts';
import { ShopCartLine, ShopItem } from '@/repository/ShopRepository';
import { ShoppingCart } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AxisOptions, FieldInput, QuantityField } from '../ItemOptions';
import { defaultValue1 } from '../shopForm';
import { axisValues, ItemGallery, SizeChartLink, useMoney } from '../ShopParts';
import { useItemChoice } from '../useItemChoice';

const FORM_ID = 'shop-round-item-form';

type Payload = { item: ShopItem; line?: ShopCartLine };

/** Picks variant, quantity and the item's custom fields for one cart entry of a round. */
export const RoundItemDialog = ({ payload: { item, line }, open, onClose }: DialogProps<Payload, ShopCartLine>) => {
  const { t } = useTranslation();
  const money = useMoney();
  const { values1, values2 } = axisValues(item);
  const choice = useItemChoice(item, () => {
    const lineVariant = item.variants.find((variant) => variant.id === line?.variant);
    return {
      value1: lineVariant?.value1 ?? defaultValue1(item.variants),
      value2: lineVariant?.value2 ?? (values2.length === 1 ? values2[0] : null),
      quantity: line?.quantity ?? 1,
      fields: line?.fields ?? {},
    };
  });
  const { variant, quantity } = choice;
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (!variant || !choice.fieldsValid) return;
    onClose({ variant: variant.id, quantity, fields: choice.filledFields });
  };

  const total = money(choice.totalPrice);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-[min(92dvh,48rem)] md:w-[min(calc(100%-3rem),32rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1 truncate">{item.name}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="p-0">
          <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 p-3 pb-6">
            {item.images.length > 0 && <ItemGallery item={item} />}
            <div>
              <p className="font-semibold">{money(choice.basePrice)}</p>
              {item.description && (
                <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{item.description}</p>
              )}
            </div>
            <SizeChartLink item={item} />
            {item.axis1 && values1.length > 1 && (
              <AxisOptions
                label={item.axis1}
                options={values1}
                value={choice.value1}
                onChange={(value1) => choice.change({ value1 })}
              />
            )}
            {item.axis2 && values2.length > 1 && (
              <AxisOptions
                label={item.axis2}
                options={values2}
                value={choice.value2}
                onChange={(value2) => choice.change({ value2 })}
              />
            )}
            {submitted && !variant && <FieldHint error>{t('shop.round.chooseVariant')}</FieldHint>}
            {item.fields.map((field) => (
              <FieldInput
                key={field.id}
                field={field}
                value={choice.fields[field.id] ?? ''}
                error={submitted ? choice.fieldErrors[field.id] : null}
                onChange={(value) => choice.changeField(field.id, value)}
              />
            ))}
            {item.fields.length > 0 && <FieldHint>{t('shop.round.fieldsPerPiece')}</FieldHint>}
            <QuantityField value={quantity} onChange={(newQuantity) => choice.change({ quantity: newQuantity })} />
          </form>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button type="submit" form={FORM_ID} size="lg" className="w-full">
            <ShoppingCart />
            {line ? t('shop.round.updateLine', { total }) : t('shop.round.addToCart', { total })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
