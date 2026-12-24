import { useInsertItemMutation, useUpdateItemMutation } from '@/tanstack/items';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SwipeSheet } from '@/components/SwipeSheet';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { DialogProps } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { toast } from 'sonner';
import { userErrorMessage } from '@/lib/userError';
import { DEFAULT_ITEM_ICON, ITEM_ICONS } from '../itemIcons';
import { ColorField, HolderField, IconField, ITEM_COLORS } from './itemForm/ItemFields';

type EditOrAddItemDialogProps = {
  itemToEdit: ItemUpdate | null;
};

const MIN_NAME_LENGTH = 6;

const editableFields = (item: ItemUpdate | null): ItemUpdate => ({
  id: item?.id,
  name: item?.name,
  color: item?.color,
  icon: item?.icon,
  current_holder: item?.current_holder,
});

export const EditOrAddItemDialog = ({
  open,
  onClose,
  payload: { itemToEdit },
}: DialogProps<EditOrAddItemDialogProps>) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const [currentItem, setCurrentItem] = useState(() => editableFields(itemToEdit));
  // New items start with the creator as holder; the creator can pick anyone else instead.
  const [holder, setHolder] = useState<User>(user);
  const updateItemMutation = useUpdateItemMutation();
  const insertItemMutation = useInsertItemMutation();

  // The dialog was opened for another item.
  if (itemToEdit?.id !== currentItem.id) setCurrentItem(editableFields(itemToEdit));

  const change = (changes: Partial<ItemUpdate>) => setCurrentItem({ ...currentItem, ...changes });
  const color = currentItem.color || ITEM_COLORS[0];
  const icon = currentItem.icon && currentItem.icon in ITEM_ICONS ? currentItem.icon : DEFAULT_ITEM_ICON;

  const save = () => {
    const { id, name } = currentItem;
    if (!name || name.length < MIN_NAME_LENGTH) {
      toast.warning(t('keys.dialog.nameTooShort'));
      return;
    }
    const callbacks = {
      onError: (error: Error) => toast.error(userErrorMessage(error, 'errors.mutation')),
      onSuccess: () => onClose(),
    };
    if (id) updateItemMutation.mutate({ item: { ...currentItem, icon, id } }, callbacks);
    else insertItemMutation.mutate({ item: { name, color: currentItem.color, icon }, holder }, callbacks);
  };

  return (
    <SwipeSheet
      open={open}
      onClose={() => onClose(null)}
      title={currentItem.id ? t('keys.dialog.edit') : t('keys.dialog.create')}
    >
      <Field>
        <FieldLabel htmlFor="item-name">{t('keys.dialog.name')}</FieldLabel>
        <Input
          id="item-name"
          value={currentItem.name ?? ''}
          onChange={(event) => change({ name: event.target.value })}
        />
      </Field>
      <IconField icon={icon} color={color} onChange={(picked) => change({ icon: picked })} />
      <ColorField color={color} onChange={(picked) => change({ color: picked })} />
      {!currentItem.id && <HolderField holder={holder} onChange={setHolder} />}
      <Button className="w-full" onClick={save}>
        {t('common.save')}
      </Button>
    </SwipeSheet>
  );
};
