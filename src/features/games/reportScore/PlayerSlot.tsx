import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemMedia } from '@/components/ui/item';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { avatarUrlOf, isGuest, nameOf, SelectablePlayer } from './player';

/** One of the four places in the match: shows who plays, and lets you pick someone. */
export const PlayerSlot = ({
  player,
  label,
  loading,
  onPick,
  onRemove,
}: {
  player: SelectablePlayer | null;
  label: string;
  loading: boolean;
  /** Left out for a player that can't be changed. */
  onPick?: () => void;
  onRemove?: () => void;
}) => {
  const { t } = useTranslation();
  const name = player ? (nameOf(player) ?? t('games.unknown')) : t('games.report.notSelected');
  const details = player && isGuest(player) ? t('games.report.guestPlayer') : (player?.rg_id ?? label);

  return (
    <Item variant="outline" className="pr-1" onClick={onPick}>
      <div className="w-full h-full flex flex-row min-w-0">
        <ItemMedia>
          <Avatar className="mr-2">
            <AvatarImage src={(player && avatarUrlOf(player)) || undefined} alt={name} />
            <AvatarFallback>{(player && name[0]) || 'U'}</AvatarFallback>
          </Avatar>
        </ItemMedia>
        <ItemContent className="min-w-0 flex-1">
          <div>
            <div className="truncate">{loading ? t('games.report.loading') : name}</div>
            <div className="text-xs text-muted-foreground truncate">{details}</div>
          </div>
        </ItemContent>
        {player && onRemove && (
          <ItemActions>
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={(event) => {
                event.stopPropagation();
                onRemove();
              }}
            >
              <Trash2 />
            </Button>
          </ItemActions>
        )}
      </div>
    </Item>
  );
};
