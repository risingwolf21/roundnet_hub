import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Switch } from '@/components/ui/switch';
import { DialogProps } from '@/contexts/DialogsProvider';
import { DrinkRepository } from '@/repository/DrinkRepository';
import { EuroIcon } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { v4 as uuid } from 'uuid';
import { dataURLtoFile } from '../../../utils';
import { DrinkImageField } from './DrinkImageField';

type EditDrinkDialogProps = {
  drink: Drink;
};

const EditDrinkDialog = ({ payload: { drink }, open, onClose }: DialogProps<EditDrinkDialogProps, Drink | null>) => {
  const { t } = useTranslation();
  // A new picture is only uploaded when the drink is saved.
  const [croppedImage, setCroppedImage] = useState<string | null>(null);
  const [savedImage, setSavedImage] = useState(drink.imageUrl);
  const [active, setActive] = useState(drink.active);

  const removeImage = () => {
    if (croppedImage) setCroppedImage(null);
    else setSavedImage(null);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get('name')?.toString();
    const price = form.get('price')?.toString();
    const stock = form.get('stock')?.toString();
    if (!name || !price || !stock) return;

    const uploadedImage = croppedImage && (await uploadImage(croppedImage));
    setCroppedImage(null);
    onClose({
      id: drink.id,
      name,
      price: Number.parseFloat(price),
      imageUrl: uploadedImage || savedImage,
      active,
      stock: Number.parseFloat(stock),
      type: drink.type,
    } as Drink);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant={'drawer'}>
        <form onSubmit={save} noValidate className="flex flex-col h-full overflow-hidden">
          <DialogHeader className="p-4 pb-2 border-b text-left">
            <DialogTitle>{drink.id ? t('drinks.editDrink') : t('drinks.createDrink')}</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto min-h-0 p-4 gap-6 flex flex-col no-scrollbar">
            <DrinkImageField image={croppedImage ?? savedImage} onCropped={setCroppedImage} onRemove={removeImage} />

            <Field>
              <FieldLabel htmlFor="name">{t('drinks.edit.name')}</FieldLabel>
              <Input id="name" name="name" placeholder={t('drinks.edit.name')} defaultValue={drink.name ?? ''} />
            </Field>

            <Field>
              <FieldLabel htmlFor="price">{t('drinks.edit.price')}</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="price"
                  name="price"
                  type="number"
                  placeholder={t('drinks.edit.price')}
                  defaultValue={drink.price ?? ''}
                />
                <InputGroupAddon align="inline-end">
                  <EuroIcon />
                </InputGroupAddon>
              </InputGroup>
            </Field>

            <Field>
              <FieldLabel htmlFor="stock">{t('drinks.edit.quantity')}</FieldLabel>
              <Input
                id="stock"
                name="stock"
                type="number"
                placeholder={t('drinks.edit.quantity')}
                defaultValue={drink.stock ?? ''}
              />
            </Field>

            <Field orientation="horizontal" className="max-w-sm">
              <FieldContent>
                <FieldLabel htmlFor="switch-active">{t('drinks.edit.active')}</FieldLabel>
                <FieldDescription>{t('drinks.edit.activeDescription')}</FieldDescription>
              </FieldContent>
              <Switch id="switch-active" checked={active} onCheckedChange={setActive} />
            </Field>
          </div>
          <DialogFooter className="p-4 border-t shrink-0 m-0">
            <Button type="submit">{t('common.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
export default EditDrinkDialog;

const uploadImage = (imageDataUrl: string) =>
  DrinkRepository.uploadDrinkImage(dataURLtoFile(imageDataUrl, `${uuid()}.jpg`));
