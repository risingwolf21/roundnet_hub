import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { type Reaction, REACTIONS } from '@/repository/reactions';
import { SmilePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ReactionPickerDialog, ReactorsDialog } from './ReactionDialogs';

const CHIP = 'inline-flex items-center gap-1.5 rounded-full border bg-card text-sm font-semibold tabular-nums';

type Props = {
  reactions: Reaction[];
  /** Called with the picked emoji and your reaction so far. Without it, reactions can only be looked at. */
  onReact?: (emoji: string, current: string | null) => void;
  pending?: boolean;
  /** Smaller chips, for the messages of a chat. */
  compact?: boolean;
};

/** Emoji chips with counts (tap: who reacted) and a button to pick your reaction. */
export const ReactionBar = ({ reactions, onReact, pending, compact }: Props) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();

  const own = reactions.find((reaction) => reaction.user_id === user.id)?.emoji ?? null;
  const counts = REACTIONS.map((emoji) => ({
    emoji,
    count: reactions.filter((reaction) => reaction.emoji === emoji).length,
  })).filter((entry) => entry.count > 0);
  const height = compact ? 'h-8' : 'h-10';

  const showReactors = () => dialogs.open(ReactorsDialog, { reactions });

  const pick = async () => {
    const result = await dialogs.open(ReactionPickerDialog, { current: own, total: reactions.length });
    if (result === 'reactors') showReactors();
    else if (result) onReact?.(result, own);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {counts.map(({ emoji, count }) => {
        const name = t(`announcements.reactions.names.${emoji}`);
        return (
          <button
            key={emoji}
            type="button"
            className={cn(
              CHIP,
              height,
              compact ? 'px-2.5' : 'px-3',
              emoji === own && 'border-primary/50 bg-primary/10 text-primary'
            )}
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
      {onReact && (
        <button
          type="button"
          className={cn(CHIP, height, 'w-10 justify-center text-muted-foreground')}
          aria-label={t('announcements.reactions.add')}
          disabled={pending}
          onClick={pick}
        >
          <SmilePlus className="size-4" />
        </button>
      )}
    </div>
  );
};
