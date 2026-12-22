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
import { Spinner } from '@/components/ui/spinner';
import { DialogProps } from '@/contexts/DialogsProvider';
import { ShopGroup, ShopItem, ShopRound } from '@/repository/ShopRepository';
import { useSaveShopItem } from '@/tanstack/shop';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArchiveItem } from './itemForm/ArchiveItem';
import { BasicsSection } from './itemForm/BasicsSection';
import { CustomFieldsSection } from './itemForm/CustomFieldsSection';
import {
  createItemForm,
  findItemProblems,
  initialGroup,
  ItemForm,
  toItemDraft,
  toItemFiles,
} from './itemForm/itemForm';
import { PhotosSection } from './itemForm/PhotosSection';
import { StockSection } from './itemForm/StockSection';
import { VariantsSection } from './itemForm/VariantsSection';

const FORM_ID = 'shop-item-form';

type Payload = {
  /** The item to change; none to create one. */
  item?: ShopItem;
  groups: ShopGroup[];
  /** The group order the item belongs to; none for a stock item. */
  round?: ShopRound;
};

/**
 * The form to create or change an item. This file holds what is typed and puts the sections together.
 * In `itemForm/`: one file per section, and `itemForm.ts` with the rules an item must follow and what is saved.
 */
export const ShopItemDialog = ({ payload: { item, groups, round }, open, onClose }: DialogProps<Payload, string>) => {
  const { t } = useTranslation();
  const saveItem = useSaveShopItem();
  const [form, setForm] = useState<ItemForm>(() => createItemForm(item, initialGroup(item, round, groups)));
  const [triedToSave, setTriedToSave] = useState(false);

  const roundId = round?.id ?? item?.round ?? null;
  const problems = findItemProblems(form, item);
  const changeForm = (changes: Partial<ItemForm>) => setForm((current) => ({ ...current, ...changes }));
  const sectionProps = { form, changeForm, problems: triedToSave ? problems : [] };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saveItem.isPending) return;
    setTriedToSave(true);
    if (problems.length > 0) return;
    try {
      const id = await saveItem.mutateAsync({
        item,
        draft: toItemDraft(form, roundId),
        files: toItemFiles(form, item),
      });
      toast.success(item ? t('shop.form.saved') : t('shop.form.created'));
      onClose(id);
    } catch {
      // The mutation cache shows the error toast; the form stays open.
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-[min(92dvh,52rem)] md:w-[min(calc(100%-3rem),40rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">{item ? t('shop.form.titleEdit') : t('shop.form.titleCreate')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="bg-muted/30 p-0">
          <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 p-3 pb-6">
            <BasicsSection {...sectionProps} groups={item || roundId ? undefined : groups} />
            <PhotosSection {...sectionProps} item={item} />
            <VariantsSection {...sectionProps} />
            <CustomFieldsSection {...sectionProps} isRoundItem={!!roundId} />
            {/* Items of a group order are ordered from the supplier afterwards, so they have no stock. */}
            {!roundId && <StockSection form={form} changeForm={changeForm} />}
            {item && <ArchiveItem item={item} onDone={() => onClose(item.id)} />}
          </form>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button type="submit" form={FORM_ID} size="lg" className="w-full" disabled={saveItem.isPending}>
            {saveItem.isPending && <Spinner />}
            {item ? t('shop.form.save') : t('shop.form.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
