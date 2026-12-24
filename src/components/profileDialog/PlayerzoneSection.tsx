import { ListSectionHeader } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Copy } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import pzLogo from '../../images/pz_logo.svg';
import { ProBadge } from './ProfileHeader';

/** The RG ID with a copy button, and the RG index. Shows only what the player has and does not hide. */
export const PlayerzoneSection = ({
  rgId,
  rgIndex,
  isPro,
}: {
  rgId: string | null | undefined;
  rgIndex: number | null | undefined;
  isPro: boolean;
}) => {
  const { t } = useTranslation();
  if (!rgId && !rgIndex) return null;

  const copyRgId = () => {
    navigator.clipboard.writeText(rgId ?? '');
    toast.success(t('profile.dialog.rgIdCopied'));
  };
  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader title={t('profile.dialog.playerzone')} />
      {rgId && (
        <PlayerzoneItem value={rgId} label={t('profile.dialog.rgId')}>
          <Button variant="outline" size="icon-lg" aria-label={t('profile.dialog.copyRgId')} onClick={copyRgId}>
            <Copy />
          </Button>
        </PlayerzoneItem>
      )}
      {!!rgIndex && rgIndex > 0 && (
        <PlayerzoneItem value={rgIndex} label={t('profile.dialog.rgIndex')}>
          {isPro && <ProBadge />}
        </PlayerzoneItem>
      )}
    </section>
  );
};

const PlayerzoneItem = ({ value, label, children }: { value: string | number; label: string; children: ReactNode }) => {
  const { t } = useTranslation();
  return (
    <Item variant="outline">
      <ItemMedia>
        <img
          src={pzLogo}
          alt={t('profile.dialog.pzLogoAlt')}
          width="20"
          height="20"
          className="dark:invert dark:hue-rotate-180"
        />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{value}</ItemTitle>
        <ItemDescription>{label}</ItemDescription>
      </ItemContent>
      <ItemActions>{children}</ItemActions>
    </Item>
  );
};
