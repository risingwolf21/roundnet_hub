import { DangerZone } from '@/components/DangerZone';
import { useDialogs } from '@/contexts/DialogsProvider';
import { errorReason } from '@/lib/userError';
import { useDeleteMatch } from '@/tanstack/games';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';

export const DeleteMatch = ({ matchId }: { matchId?: string }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const deleteMatch = useDeleteMatch(matchId);

  const handleDelete = async () => {
    if (!(await dialogs.confirm(t('games.information.deleteConfirm')))) return;
    // mutateAsync, not mutate callbacks: the live update may take this part off the screen first.
    try {
      await deleteMatch.mutateAsync();
      navigate('/matches');
    } catch (error) {
      toast.error(t('games.information.deleteError', { error: errorReason(error) }));
    }
  };

  return (
    <DangerZone
      description={t('games.information.deleteDescription')}
      actionLabel={t('games.information.delete')}
      icon={<Trash2 />}
      loading={deleteMatch.isPending}
      onAction={handleDelete}
    />
  );
};
