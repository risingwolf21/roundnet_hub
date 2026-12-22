import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ANNOUNCEMENT_REACTIONS } from '@/repository/AnnouncementRepository';
import { useAnnouncementReactions, useReactToAnnouncement } from '@/tanstack/announcements';
import { SmilePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ReactionPickerDialog, ReactorsDialog } from './dialogs/ReactionDialogs';

const chip =
  'inline-flex h-10 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-semibold tabular-nums';

/** Emoji chips with counts (tap: who reacted) and a button to pick your reaction. */
export const AnnouncementReactions = ({ id }: { id: string }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const { data: reactions = [] } = useAnnouncementReactions(id);
  const react = useReactToAnnouncement(id);

  const own = reactions.find((reaction) => reaction.user_id === user.id)?.emoji ?? null;
  const counts = ANNOUNCEMENT_REACTIONS.map((emoji) => ({
    emoji,
    count: reactions.filter((reaction) => reaction.emoji === emoji).length,
  })).filter((entry) => entry.count > 0);

  const showReactors = () => dialogs.open(ReactorsDialog, { id });

  const pick = async () => {
    const result = await dialogs.open(ReactionPickerDialog, { current: own, total: reactions.length });
    if (result === 'reactors') showReactors();
    else if (result) react.mutate({ emoji: result, current: own });
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {counts.map(({ emoji, count }) => {
        const name = t(`announcements.reactions.names.${emoji}`);
        return (
          <button
            key={emoji}
            type="button"
            className={cn(chip, emoji === own && 'border-primary/50 bg-primary/10 text-primary')}
            aria-label={t(emoji === own ? 'announcements.reactions.chipOwn' : 'announcements.reactions.chip', {
              name,
              count,
            })}
            onClick={showReactors}
          >
            <span aria-hidden>{emoji}</span>
            {count}
          </button>
        );
      })}
      <button
        type="button"
        className={cn(chip, 'w-10 justify-center px-0 text-muted-foreground')}
        aria-label={t('announcements.reactions.add')}
        disabled={react.isPending}
        onClick={pick}
      >
        <SmilePlus className="size-4" />
      </button>
    </div>
  );
};
