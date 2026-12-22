import { DangerZone } from '@/components/DangerZone';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { ShopItem } from '@/repository/ShopRepository';
import { useArchiveShopItem } from '@/tanstack/shop';
import { Archive, ArchiveRestore } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** Takes the item out of the shop, or brings an archived one back. */
export const ArchiveItem = ({ item, onDone }: { item: ShopItem; onDone: () => void }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const archiveItem = useArchiveShopItem();

  const archive = async () => {
    const confirmed = await dialogs.confirm(t('shop.form.archiveConfirm'), {
      message: t('shop.form.archiveDescription'),
      okText: t('shop.form.archive'),
    });
    if (!confirmed) return;
    await archiveItem.mutateAsync({ id: item.id, archived: true });
    toast.success(t('shop.form.archived'));
    onDone();
  };

  const restore = async () => {
    await archiveItem.mutateAsync({ id: item.id, archived: false });
    toast.success(t('shop.form.restored'));
    onDone();
  };

  if (item.archived_at) {
    return (
      <Button type="button" variant="outline" className="self-start" disabled={archiveItem.isPending} onClick={restore}>
        {archiveItem.isPending ? <Spinner /> : <ArchiveRestore />}
        {t('shop.form.restore')}
      </Button>
    );
  }
  return (
    <DangerZone
      description={t('shop.form.archiveDescription')}
      actionLabel={t('shop.form.archive')}
      icon={<Archive />}
      loading={archiveItem.isPending}
      onAction={archive}
    />
  );
};
