import { useInsertItemMutation, useUpdateItemMutation } from '@/tanstack/items';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SwipeSheet } from '@/components/SwipeSheet';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { DialogProps, useDialogs } from '@/contexts/DialogsProvider';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ChevronRight } from 'lucide-react';
import { getInitials } from '@/utils';
import { useGrants } from '@/features/auth/GrantsContext';
import { toast } from 'sonner';
import { userErrorMessage } from '@/lib/userError';
import { cn } from '@/lib/utils';
import { DEFAULT_ITEM_ICON, ITEM_ICONS } from '../itemIcons';

/** Colours to pick from: distinct at a glance on the list and in event chips. */
const ITEM_COLORS = ['#16a34a', '#eab308', '#dc2626', '#2563eb', '#7c3aed', '#111111', '#6b7280'];

type EditOrAddItemDialogProps = {
  itemToEdit: ItemUpdate | null;
};

export const EditOrAddItemDialog = ({
  open,
  onClose,
  payload: { itemToEdit },
}: DialogProps<EditOrAddItemDialogProps>) => {
  const { t } = useTranslation();
  const [currentItem, setCurrentItem] = useState<ItemUpdate>({
    id: itemToEdit?.id,
    name: itemToEdit?.name,
    color: itemToEdit?.color,
    icon: itemToEdit?.icon,
    current_holder: itemToEdit?.current_holder,
  });

  const { user } = useGrants();
  const dialogs = useDialogs();
  // New items start with the creator as holder; the creator can pick anyone else instead.
  const [holder, setHolder] = useState<User>(user);

  const updateItemMutation = useUpdateItemMutation();
  const insertItemMutation = useInsertItemMutation();

  if (itemToEdit?.id !== currentItem.id) {
    setCurrentItem({
      id: itemToEdit?.id,
      name: itemToEdit?.name,
      color: itemToEdit?.color,
      icon: itemToEdit?.icon,
      current_holder: itemToEdit?.current_holder,
    });
  }

  const handleSubmit = async () => {
    if (!currentItem.name || currentItem.name.length < 6) {
      toast.warning(t('keys.dialog.nameTooShort'));
      return;
    }
    console.log(currentItem);
    if (currentItem.id) {
      updateItemMutation.mutate(
        {
          item: { ...currentItem, icon, id: currentItem.id },
        },
        {
          onError: (error) => toast.error(userErrorMessage(error, 'errors.mutation')),
          onSuccess: () => onClose(),
        }
      );
    } else {
      insertItemMutation.mutate(
        {
          item: {
            name: currentItem.name,
            color: currentItem.color,
            icon,
          },
          holder,
        },
        {
          onError: (error) => toast.error(userErrorMessage(error, 'errors.mutation')),
          onSuccess: () => onClose(),
        }
      );
    }
  };

  const color = currentItem.color || ITEM_COLORS[0];
  const icon = currentItem.icon && currentItem.icon in ITEM_ICONS ? currentItem.icon : DEFAULT_ITEM_ICON;
  // A colour set earlier with the old colour field stays selectable.
  const colors = ITEM_COLORS.includes(color) ? ITEM_COLORS : [color, ...ITEM_COLORS];

  return (
    <SwipeSheet
      open={open}
      onClose={() => onClose(null)}
      title={(currentItem.id ?? 0) > 0 ? t('keys.dialog.edit') : t('keys.dialog.create')}
    >
      <Field>
        <FieldLabel htmlFor="item-name">{t('keys.dialog.name')}</FieldLabel>
        <Input
          id="item-name"
          value={currentItem?.name ?? ''}
          onChange={(event) => setCurrentItem({ ...currentItem, name: event.target.value })}
        />
      </Field>
      <Field>
        <FieldLabel>{t('keys.dialog.icon')}</FieldLabel>
        <div role="radiogroup" aria-label={t('keys.dialog.icon')} className="grid grid-cols-6 gap-2 py-1">
          {Object.entries(ITEM_ICONS).map(([name, Icon]) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={name === icon}
              aria-label={t(`keys.icons.${name}`)}
              onClick={() => setCurrentItem({ ...currentItem, icon: name })}
              className={cn(
                'grid h-11 place-items-center rounded-lg border text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                name === icon &&
                  'border-2 border-[color:var(--item-color)] bg-[color:var(--item-color)]/10 text-[color:var(--item-color)]'
              )}
              style={{ '--item-color': color } as React.CSSProperties}
            >
              <Icon className="size-5" />
            </button>
          ))}
        </div>
      </Field>
      <Field>
        <FieldLabel>{t('common.color')}</FieldLabel>
        <div role="radiogroup" aria-label={t('common.color')} className="flex flex-wrap gap-3 py-1">
          {colors.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={option === color}
              aria-label={option}
              onClick={() => setCurrentItem({ ...currentItem, color: option })}
              className={cn(
                'size-9 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                option === color && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
              )}
              style={{ backgroundColor: option }}
            />
          ))}
        </div>
      </Field>
      {!currentItem.id && (
        <Field>
          <FieldLabel htmlFor="item-holder">{t('keys.dialog.holder')}</FieldLabel>
          <button
            id="item-holder"
            type="button"
            onClick={async () => {
              const picked = await dialogs.selectSingleUser([holder.id]);
              if (picked) setHolder(picked);
            }}
            className="flex h-11 items-center gap-2 rounded-lg border px-3 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Avatar size="sm" className="size-6">
              <AvatarImage src={holder.avatarUrl || undefined} alt="" />
              <AvatarFallback className="text-[10px]">{getInitials(holder.name ?? '')}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate">
              {holder.id === user.id ? t('keys.screen.you') : holder.name}
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </button>
        </Field>
      )}
      <Button className="w-full" onClick={handleSubmit}>
        {t('common.save')}
      </Button>
    </SwipeSheet>
  );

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
