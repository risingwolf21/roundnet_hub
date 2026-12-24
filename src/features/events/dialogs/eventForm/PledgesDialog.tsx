import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Item, ItemContent } from '@/components/ui/item';
import { DialogProps } from '@/contexts/DialogsProvider';
import { formatDateToDatabase } from '@/utils';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

type PledgesDialogProps = {
  bringItems: BringItems[];
  user: User;
  eventId: string;
};

/** Edits the list of things to bring. Closing it in any way keeps the changes. */
export const PledgesDialog = ({
  open,
  onClose,
  payload: { bringItems, user, eventId },
}: DialogProps<PledgesDialogProps, BringItems[]>) => {
  const { t } = useTranslation();
  const [items, setItems] = useState(bringItems);

  // By position, because new items don't have an id yet.
  const changeItem = (position: number, changes: Partial<BringItems>) =>
    setItems(items.map((item, index) => (index === position ? { ...item, ...changes } : item)));
  const removeItem = (position: number) => setItems(items.filter((_, index) => index !== position));
  const addItem = () => setItems([...items, createEmptyItem(eventId, user.id)]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(items)}>
      <DialogContent variant="drawer">
        <DialogHeader className="px-4">
          <DialogTitle>{t('events.creation.bringItems')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-2">
            {items.map((item, index) => (
              <Item variant="outline" key={item.id || index}>
                <ItemContent className="flex flex-1 flex-row">
                  <Input
                    className="flex-grow"
                    placeholder={t('events.creation.item')}
                    value={item.name}
                    onChange={(event) => changeItem(index, { name: event.target.value })}
                  />
                  <Input
                    className="flex-none w-24"
                    type="number"
                    placeholder={t('events.creation.quantity')}
                    value={item.required_qty ?? 0}
                    onChange={(event) => changeItem(index, { required_qty: parseQuantity(event.target.value) })}
                  />
                  <Button className="flex-shrink" variant="outline" onClick={() => removeItem(index)}>
                    <Trash2 />
                  </Button>
                </ItemContent>
              </Item>
            ))}
          </div>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button onClick={addItem}>{t('events.creation.add')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Empty or invalid text counts as 0. */
const parseQuantity = (text: string) => Math.max(0, Number.parseInt(text) || 0);

const createEmptyItem = (eventId: string, userId: string): BringItems => ({
  id: '',
  event: eventId,
  name: '',
  required_qty: 1,
  unit: 'Stk.',
  notes: '',
  sort_order: 0,
  created_at: formatDateToDatabase(Date.now()),
  created_by: userId,
});
