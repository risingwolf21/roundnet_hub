import { sideBar, type SideBarTone } from '@/components/list/ListParts';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { getInitials } from '@/utils';
import { TriangleAlert } from 'lucide-react';
import type { CSSProperties, MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';
import { EditOrAddItemDialog } from './dialogs/EditOrAddItemDialog';
import { ItemIcon } from './itemIcons';
import type { HandOver } from './useHandOver';

/** An item with its holder. The button takes it, or passes it on if I have it; managers edit it with a tap. */
export const ItemRow = ({
  item,
  tone,
  isHandingOver,
  onHandOver,
}: {
  item: FullItemHolder;
  tone: SideBarTone;
  isHandingOver: boolean;
  /** Left out when the user may not change the holder. */
  onHandOver?: HandOver;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { user, hasPerm } = useGrants();
  const canManage = hasPerm('items.manage');
  const holder = item.full_current_holder;
  const isMine = holder?.id === user.id;

  const takeOrPassOn = async (event: MouseEvent) => {
    event.stopPropagation();
    if (!isMine) {
      await onHandOver?.(item, holder, user);
      return;
    }
    const target = await dialogs.selectSingleUser([user.id]);
    if (target) await onHandOver?.(item, target, target);
  };

  return (
    <Item
      variant="outline"
      className={cn(sideBar(tone), canManage && 'cursor-pointer')}
      onClick={canManage ? () => dialogs.open(EditOrAddItemDialog, { itemToEdit: item }) : undefined}
    >
      <ItemMedia>
        <span
          className="grid size-10 place-items-center rounded-lg bg-[color:var(--item-color)]/15 text-[color:var(--item-color)]"
          style={{ '--item-color': visibleColor(item.color) ?? 'var(--primary)' } as CSSProperties}
        >
          <ItemIcon icon={item.icon} className="size-5" />
        </span>
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="line-clamp-2 break-words">{item.name}</ItemTitle>
        <ItemDescription className="flex min-w-0 items-center gap-1.5">
          {holder ? (
            <>
              <Avatar size="sm" className="size-5">
                <AvatarImage src={holder.avatarUrl || undefined} alt="" />
                <AvatarFallback className="text-[10px]">{getInitials(holder.name ?? '')}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 truncate">{isMine ? t('keys.screen.you') : holder.name}</span>
            </>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 text-warning">
              <TriangleAlert className="size-3.5 shrink-0" />
              <span className="truncate">{t('keys.screen.noHolder')}</span>
            </span>
          )}
        </ItemDescription>
      </ItemContent>
      {onHandOver && (
        <ItemActions>
          <Button variant={isMine ? 'default' : 'outline'} disabled={isHandingOver} onClick={takeOrPassOn}>
            {isHandingOver && <Spinner />}
            {isMine ? t('handover_key') : t('take_key')}
          </Button>
        </ItemActions>
      )}
    </Item>
  );
};
