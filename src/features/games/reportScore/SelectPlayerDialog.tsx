import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Separator } from '@/components/ui/separator';
import { DialogProps, useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CreateGuestDialog } from './CreateGuestDialog';
import { avatarUrlOf, isGuest, nameOf, SelectablePlayer } from './player';

type Payload = {
  players: SelectablePlayer[];
  /** Players who are already in the match; they are shown, but can't be picked again. */
  selectedPlayers: SelectablePlayer[];
};

/** Pick a player for the match, or create a guest. */
export const SelectPlayerDialog = ({
  open,
  onClose,
  payload: { players, selectedPlayers },
}: DialogProps<Payload, SelectablePlayer>) => {
  const dialogs = useDialogs();
  const [search, setSearch] = useState('');

  const matchesSearch = (player: SelectablePlayer) =>
    (nameOf(player) ?? '').toLowerCase().includes(search.toLowerCase());
  const isSelected = (player: SelectablePlayer) =>
    selectedPlayers.some((selected) => selected.player === player.player);

  const createGuest = async () => {
    const guest = await dialogs.open(CreateGuestDialog, null);
    if (guest) onClose(guest);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="fullscreen">
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">
            <div className="relative w-full max-w-md flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full rounded-full bg-muted/50 pl-9 focus-visible:bg-background"
              />
            </div>
          </DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
            <Has perm="games.create.guest-player">
              <NewGuestRow onCreate={createGuest} />
              <Separator />
            </Has>
            {players.filter(matchesSearch).map((player) => (
              <PlayerOption
                key={player.player}
                player={player}
                disabled={isSelected(player)}
                onClick={() => onClose(player)}
              />
            ))}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
};

const NewGuestRow = ({ onCreate }: { onCreate: () => void }) => {
  const { t } = useTranslation();
  return (
    <Item>
      <ItemMedia>
        <Avatar className="mr-2">
          <AvatarFallback className="text-xs">
            <Plus className="size-4" />
          </AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent className="flex flex-row w-full">
        <ItemTitle className="flex-1">{t('games.report.newGuestPlayer')}</ItemTitle>
        <ItemActions className="flex-shrink">
          <Button onClick={onCreate}>{t('games.report.create')}</Button>
        </ItemActions>
      </ItemContent>
    </Item>
  );
};

const PlayerOption = ({
  player,
  disabled,
  onClick,
}: {
  player: SelectablePlayer;
  disabled: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();
  const name = nameOf(player) ?? t('games.unknown');
  return (
    <Item
      data-disabled={disabled}
      onClick={() => !disabled && onClick()}
      className="data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50"
    >
      <ItemMedia>
        <Avatar className="mr-2">
          <AvatarImage src={avatarUrlOf(player) || undefined} alt={name || undefined} />
          <AvatarFallback>{name[0]}</AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent>
        <div>
          <div className="truncate">{name}</div>
          <div className="text-xs text-muted-foreground truncate">
            {isGuest(player) ? t('games.report.guestPlayer') : t('userName')}
          </div>
        </div>
      </ItemContent>
    </Item>
  );
};
