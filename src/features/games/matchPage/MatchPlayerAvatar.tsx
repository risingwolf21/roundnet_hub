import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useDialogs } from '@/contexts/DialogsProvider';
import { MatchPlayer, playerName } from './match';

/** The picture of a player; opens the profile of players with an account. */
export const MatchPlayerAvatar = ({ matchPlayer, className }: { matchPlayer: MatchPlayer; className?: string }) => {
  const dialogs = useDialogs();
  const { user } = matchPlayer;
  const name = playerName(matchPlayer);
  return (
    <Avatar className={className} onClick={() => user && dialogs.userProfile(user.id)}>
      <AvatarImage src={user?.avatarUrl || undefined} alt={name} />
      <AvatarFallback>{name[0] ?? 'U'}</AvatarFallback>
    </Avatar>
  );
};
