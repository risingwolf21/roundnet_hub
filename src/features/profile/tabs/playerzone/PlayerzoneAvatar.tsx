import { Button } from '@/components/ui/button';
import { Image, UploadCloud } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The picture from Playerzone, with a button that makes it the profile picture. */
export const PlayerzoneAvatar = ({ url, onUse }: { url?: string | null; onUse: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-4">
      <div className="flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed hover:opacity-95">
        {url ? (
          <img src={url} alt={t('profile.account.avatarPreview')} className="h-full w-full object-cover" />
        ) : (
          <Image />
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" disabled={!url} onClick={onUse} className="flex items-center gap-2">
          <UploadCloud />
          {t('profile.playerzone.useAsAvatar')}
        </Button>
      </div>
    </div>
  );
};
