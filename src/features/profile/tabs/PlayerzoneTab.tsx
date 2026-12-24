import { CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { errorReason } from '@/lib/userError';
import { useUpdateAvatarFromPlayerMutation } from '@/tanstack/user';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PlayerzoneAvatar } from './playerzone/PlayerzoneAvatar';
import { PlayerzoneProfileForm } from './playerzone/PlayerzoneProfileForm';
import { RankingSettings } from './playerzone/RankingSettings';

export const PlayerzoneTab = ({ user, player_data }: { user: UserWithGroups; player_data: PlayerPublic | null }) => {
  const { t } = useTranslation();
  const updateAvatarFromPlayer = useUpdateAvatarFromPlayerMutation(user);
  const [savingAvatar, setSavingAvatar] = useState(false);

  const copyToProfilePicture = () => {
    setSavingAvatar(true);
    updateAvatarFromPlayer.mutate(
      { avatarUrl: player_data?.rg_avatar_url },
      {
        onSuccess: () => toast.success(t('profile.playerzone.avatarSuccess')),
        onError: (error) => toast.error(t('profile.playerzone.avatarError', { error: errorReason(error) })),
        onSettled: () => setSavingAvatar(false),
      }
    );
  };

  return (
    <CardContent>
      <div className="space-y-2 lg:col-span-2">
        <PlayerzoneAvatar url={player_data?.rg_avatar_url} onUse={copyToProfilePicture} />
        <PlayerzoneProfileForm user={user} player={player_data} busy={savingAvatar} />
      </div>
      <Separator className="my-6" />
      {player_data !== null && <RankingSettings user={user} player={player_data} />}
    </CardContent>
  );
};
