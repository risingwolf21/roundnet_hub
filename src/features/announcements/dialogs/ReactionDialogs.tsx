import { ListError, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { DialogProps } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ANNOUNCEMENT_REACTIONS } from '@/repository/AnnouncementRepository';
import { useAnnouncementReactions } from '@/tanstack/announcements';
import { getInitials } from '@/utils';
import { Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SwipeSheet } from '@/components/SwipeSheet';

/** The six emojis; returns the tapped one, or 'reactors' for the "who reacted" button. */
export const ReactionPickerDialog = ({
  payload: { current, total },
  open,
  onClose,
}: DialogProps<{ current: string | null; total: number }, string>) => {
  const { t } = useTranslation();
  return (
    <SwipeSheet open={open} onClose={() => onClose(null)} title={t('announcements.reactions.pickerTitle')}>
      <div role="radiogroup" aria-label={t('announcements.reactions.pickerLabel')} className="grid grid-cols-6 gap-1.5">
        {ANNOUNCEMENT_REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            role="radio"
            aria-checked={current === emoji}
            aria-label={t(`announcements.reactions.names.${emoji}`)}
            onClick={() => onClose(emoji)}
            className={cn(
              'flex h-14 items-center justify-center rounded-xl border border-transparent bg-muted text-3xl',
              current === emoji && 'border-primary bg-primary/10'
            )}
          >
            {emoji}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t('announcements.reactions.pickerHint')}</p>
      {total > 0 && (
        <Button variant="outline" size="lg" onClick={() => onClose('reactors')}>
          <Users />
          {t('announcements.reactions.whoReacted', { count: total })}
        </Button>
      )}
    </SwipeSheet>
  );
};

/** Who reacted with what, filterable by emoji. Everyone who sees the announcement may look. */
export const ReactorsDialog = ({ payload: { id }, open, onClose }: DialogProps<{ id: string }>) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: reactions = [], isLoading, error, refetch } = useAnnouncementReactions(id);
  const [tab, setTab] = useState<string>('all');

  const used = ANNOUNCEMENT_REACTIONS.filter((emoji) => reactions.some((reaction) => reaction.emoji === emoji));
  const shown = tab === 'all' ? reactions : reactions.filter((reaction) => reaction.emoji === tab);
  const title = t('announcements.reactions.title', { count: reactions.length });

  return (
    <SwipeSheet open={open} onClose={() => onClose(null)} title={title}>
      <SegmentedControl
        ariaLabel={title}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'all', label: t('announcements.reactions.all'), count: reactions.length },
          ...used.map((emoji) => ({
            value: emoji,
            label: emoji,
            count: reactions.filter((reaction) => reaction.emoji === emoji).length,
          })),
        ]}
      />
      {isLoading && <ListSkeleton rows={3} />}
      {error && (
        <ListError
          title={t('announcements.reactions.loadError')}
          description={error.message}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => refetch()}
        />
      )}
      <ul className="flex flex-col">
        {shown.map((entry) => (
          <li key={entry.user_id} className="flex items-center gap-3 py-2">
            <Avatar size="sm">
              <AvatarImage src={entry.avatar_url ?? undefined} alt={entry.display_name} />
              <AvatarFallback>{getInitials(entry.display_name)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate text-sm">
              {entry.user_id === user.id
                ? t('announcements.reactions.you', { name: entry.display_name })
                : entry.display_name}
            </span>
            <span
              className="shrink-0 text-xl"
              role="img"
              aria-label={t(`announcements.reactions.names.${entry.emoji}`)}
            >
              {entry.emoji}
            </span>
          </li>
        ))}
      </ul>
    </SwipeSheet>
  );
};
