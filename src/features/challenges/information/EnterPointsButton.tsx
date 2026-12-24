import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { userErrorMessage } from '@/lib/userError';
import { useIncreasePointForUserMutation } from '@/tanstack/challenge';
import { captureException } from '@sentry/react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import EnterPointDialog from '../dialogs/EnterPointDialog';

/** The round button in the corner that enters my points for a day. */
export const EnterPointsButton = ({ challenge, entries }: { challenge: Challenge; entries: ChallengeStats[] }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const addPoints = useIncreasePointForUserMutation(challenge.id);

  const enterPoints = async () => {
    const result = await dialogs.open(EnterPointDialog, {
      dates: entries.map((entry) => entry.created_at),
      maxEntriesPerWeek: challenge.max_points_per_week,
      maxEntriesPerDay: challenge.max_points_per_day,
      comments_enabled: challenge.comments_enabled,
      category_enabled: challenge.category_enabled,
      category_options: challenge.category_options,
    });
    if (!result) return;
    addPoints.mutate(
      {
        user,
        challenge: challenge.id,
        created_at: result.date,
        image: result.image,
        count: result.count,
        comment: result.comment,
        category: result.category,
      },
      {
        onSuccess: (saved) =>
          toast.success(saved.imageFailedToUpload ? t('challenge.pointAddedImageFailed') : t('challenge.pointAdded')),
        onError: (error) => {
          captureException(error);
          toast.error(userErrorMessage(error, 'errors.mutation'));
        },
      }
    );
  };

  return (
    <div
      className="fixed right-[calc(1.5rem+env(safe-area-inset-right))] z-50"
      style={{ bottom: 'calc(1.5rem + max(var(--tab-bar, 0px), env(safe-area-inset-bottom)))' }}
    >
      <Button
        size="icon"
        className="h-14 w-14 rounded-full shadow-lg hover:shadow-xl bg-primary text-primary-foreground transition-all hover:-translate-y-1 active:translate-y-0 active:shadow-md"
        onClick={enterPoints}
      >
        <Plus className="h-6 w-6" />
        <span className="sr-only">{t('challenge.createPoint')}</span>
      </Button>
    </div>
  );
};
