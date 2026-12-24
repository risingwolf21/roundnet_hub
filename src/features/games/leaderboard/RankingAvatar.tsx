import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useDialogs } from '@/contexts/DialogsProvider';
import { MouseEvent } from 'react';
import { RankingEntry } from './ranking';

/** Opens the profile of players with an account; for guests the tap goes to the row around it. */
export const RankingAvatar = ({ entry, className }: { entry: RankingEntry; className?: string }) => {
  const dialogs = useDialogs();

  const openProfile = (event: MouseEvent) => {
    if (!entry.linked_user_id) return;
    event.stopPropagation();
    dialogs.userProfile(entry.linked_user_id);
  };

  return (
    <Avatar className={className} onClick={openProfile}>
      <AvatarImage src={entry.avatar_url || undefined} alt={entry.name || undefined} />
      <AvatarFallback>{entry.name ? entry.name[0] : 'U'}</AvatarFallback>
    </Avatar>
  );
};
