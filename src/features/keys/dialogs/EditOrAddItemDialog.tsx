import { useInsertItemMutation, useUpdateItemMutation } from '@/tanstack/items';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { DialogProps } from '@/contexts/DialogsProvider';
import { toast } from 'sonner';
import { userErrorMessage } from '@/lib/userError';

type EditOrAddItemDialogProps = {
  itemToEdit: ItemUpdate | null;
};

export const EditOrAddItemDialog = ({ open, onClose, payload: { itemToEdit } }: DialogProps<EditOrAddItemDialogProps>) => {
  const { t } = useTranslation();
  const [currentItem, setCurrentItem] = useState<ItemUpdate>({
    id: itemToEdit?.id,
    name: itemToEdit?.name,
    color: itemToEdit?.color,
    current_holder: itemToEdit?.current_holder,
  });

  const updateItemMutation = useUpdateItemMutation();
  const insertItemMutation = useInsertItemMutation();

  if (itemToEdit?.id !== currentItem.id) {
    setCurrentItem({
      id: itemToEdit?.id,
      name: itemToEdit?.name,
      color: itemToEdit?.color,
      current_holder: itemToEdit?.current_holder,
    });
  }

  const handleSubmit = async () => {
    if (!currentItem.name || currentItem.name.length < 6) {
      toast.warning(t('keys.dialog.nameTooShort'));
      return;
    }
    console.log(currentItem)
    if (currentItem.id) {
      updateItemMutation.mutate(
        {
          item: { ...currentItem, id: currentItem.id },
        },
        {
          onError: (e) => toast.error(userErrorMessage(e, 'errors.mutation')),
          onSuccess: () => onClose(),
        }
      );
    } else {
      insertItemMutation.mutate(
        {
          item: {
            name: currentItem.name,
            color: currentItem.color,
            current_holder: currentItem.current_holder,
          },
        },
        {
          onError: (e) => toast.error(userErrorMessage(e, 'errors.mutation')),
          onSuccess: () => onClose(),
        }
      );
    }
  };

  return <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
    <DialogContent variant={"fullscreen"}>
      <DialogHeader variant={"appbar"}>
        <DialogClose />
        <DialogTitle className="flex-1">
          {(currentItem.id ?? 0) > 0 ? t('keys.dialog.edit') : t('keys.dialog.create')}
        </DialogTitle>
        <Button className="ml-1" onClick={handleSubmit}>
          {t('common.save')}
        </Button>
      </DialogHeader>
      <DialogBody className='gap-4'>
        <Field>
          <FieldLabel htmlFor="item-name">
            {t('keys.dialog.name')}
          </FieldLabel>
          <Input
            id="item-name"
            value={currentItem?.name ?? ''}
            onChange={(e) => setCurrentItem({ ...currentItem, name: e.target.value })}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="item-name">
            {t('common.color')}
          </FieldLabel>
          <Input
            id="item-name"
            value={currentItem?.color ?? ''}
            type='color'
            onChange={(e) => setCurrentItem({ ...currentItem, color: e.target.value })}
          />
        </Field>
      </DialogBody>
    </DialogContent>
  </Dialog>

  // return (
  //   <Dialog fullScreen open={open} onClose={onClose}>
  //     <Box component="form" noValidate>

  //       <Box sx={{ pt: 'env(safe-area-inset-top)' }}>
  //         <List>
  //           <ListItem>
  //             <TextField
  //               fullWidth
  //               variant="outlined"
  //               value={currentItem?.name ?? ''}
  //               onChange={(e) => setCurrentItem({ ...currentItem, name: e.target.value })}
  //               label="Schlüsselname"
  //               margin="normal"
  //             />
  //           </ListItem>
  //           <ListItem>
  //             <ListItemAvatar>
  //               <Avatar sx={{ background: currentItem?.color ?? '#000', width: 40, height: 40, borderRadius: 2 }}>
  //                 <KeyIcon />
  //               </Avatar>
  //             </ListItemAvatar>
  //             <TextField
  //               fullWidth
  //               variant="outlined"
  //               value={currentItem?.color ?? '#000'}
  //               onChange={(e) => setCurrentItem({ ...currentItem, color: e.target.value })}
  //               label="Farbe"
  //               margin="normal"
  //             />
  //           </ListItem>
  //           <ListItem>
  //             <ListItemAvatar></ListItemAvatar>
  //             <Select
  //               fullWidth
  //               value={currentItem?.type ?? 'nothing'}
  //               onChange={(e) =>
  //                 setCurrentItem({
  //                   ...currentItem,
  //                   type: e.target.value === 'nothing' ? undefined : (e.target.value as ItemType),
  //                 })
  //               }
  //             >
  //               <MenuItem value={'mtvStorage'}>MTV Kellerschlüssel</MenuItem>
  //               <MenuItem value={'mtvGym'}>MTV Gymschlüssel</MenuItem>
  //               <MenuItem value={'mtvGymPalazzo'}>MTV Gym/Palazzoschlüssel</MenuItem>
  //               <MenuItem value={'nothing'}>Nichts</MenuItem>
  //             </Select>
  //           </ListItem>
  //         </List>
  //       </Box>
  //     </Box>
  //   </Dialog>
  // );
};
