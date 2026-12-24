import { ImageViewerDialog } from '@/components/ImageViewerDialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import type { useProfile } from '@/tanstack/user';
import { getInitials } from '@/utils';
import { useTranslation } from 'react-i18next';

type Profile = NonNullable<ReturnType<typeof useProfile>['data']>;

/** Picture, name and badges. `profile` is undefined if it could not be loaded. */
export const ProfileHeader = ({
  profile,
  isLoading,
  isSelf,
  showPro,
}: {
  profile: Profile | null | undefined;
  isLoading: boolean;
  isSelf: boolean;
  showPro: boolean;
}) => {
  const { t } = useTranslation();
  const { hasPerm } = useGrants();
  const displayName = profile?.displayName ?? '';
  const lastSeenAt = hasPerm('users.manage') && profile?.user?.last_seen_at;

  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border bg-card px-4 py-6 text-center">
      {isLoading ? (
        <>
          <Skeleton className="size-24 rounded-full" />
          <Skeleton className="mt-3 h-7 w-36" />
        </>
      ) : (
        <>
          <ProfilePicture url={profile?.avatarUrl} displayName={displayName} />
          <h2 className="mt-3 max-w-full truncate text-2xl font-semibold">{displayName}</h2>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {isSelf && <Badge variant="secondary">{t('groups.you')}</Badge>}
            {showPro && <ProBadge />}
          </div>
          {lastSeenAt && (
            <p className="text-sm text-muted-foreground">{t('profile.lastSeenAt', { date: new Date(lastSeenAt) })}</p>
          )}
        </>
      )}
    </div>
  );
};

export const ProBadge = () => {
  const { t } = useTranslation();
  return (
    <Badge variant="outline" className="border-black bg-black text-white dark:border-border">
      {t('profile.dialog.pro')}
    </Badge>
  );
};

/** A tap opens the picture large; without one the initials are shown. */
const ProfilePicture = ({ url, displayName }: { url: string | null | undefined; displayName: string }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const initials = <AvatarFallback className="text-2xl">{getInitials(displayName).slice(0, 2) || 'U'}</AvatarFallback>;
  if (!url) return <Avatar className="size-24">{initials}</Avatar>;
  return (
    <button
      type="button"
      className="rounded-full"
      aria-label={t('profile.dialog.openAvatar', { name: displayName })}
      onClick={() => dialogs.open(ImageViewerDialog, { images: [{ id: 'avatar', url }], index: 0, title: displayName })}
    >
      <Avatar className="size-24">
        <AvatarImage src={url} alt="" />
        {initials}
      </Avatar>
    </button>
  );
};
