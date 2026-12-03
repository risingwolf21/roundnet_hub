import { ListError, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DialogProps } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { ANNOUNCEMENT_REACTIONS } from '@/repository/AnnouncementRepository';
import { useAnnouncementReactions } from '@/tanstack/announcements';
import { getInitials } from '@/utils';
import { Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** The six emojis; returns the tapped one, or 'reactors' for the "who reacted" button. */
export const ReactionPickerDialog = ({
  payload: { current, total },
  open,
  onClose,
}: DialogProps<{ current: string | null; total: number }, string>) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="drawer">
        <DialogHeader>
          <DialogTitle>{t('announcements.reactions.pickerTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-3 p-4">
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
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
};

/** Who reacted with what, filterable by emoji. Everyone who sees the announcement may look. */
export const ReactorsDialog = ({ payload: { id }, open, onClose }: DialogProps<{ id: string }>) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: reactions = [], isLoading, error, refetch } = useAnnouncementReactions(id);
  const [tab, setTab] = useState<string>('all');

  const used = ANNOUNCEMENT_REACTIONS.filter((e) => reactions.some((r) => r.emoji === e));
  const shown = tab === 'all' ? reactions : reactions.filter((r) => r.emoji === tab);
  const title = t('announcements.reactions.title', { count: reactions.length });

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="drawer">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-3 p-4">
            <SegmentedControl
              ariaLabel={title}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'all', label: t('announcements.reactions.all'), count: reactions.length },
                ...used.map((e) => ({ value: e, label: e, count: reactions.filter((r) => r.emoji === e).length })),
              ]}
            />
            {isLoading && <ListSkeleton rows={3} />}
            {error && (
              <ListError title={t('announcements.reactions.loadError')} description={error.message} retryLabel={t('challenge.list.retry')} onRetry={() => refetch()} />
            )}
            <ul className="flex flex-col">
              {shown.map((x) => (
                <li key={x.user_id} className="flex items-center gap-3 py-2">
                  <Avatar size="sm">
                    <AvatarImage src={x.avatar_url ?? undefined} alt={x.display_name} />
                    <AvatarFallback>{getInitials(x.display_name)}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {x.user_id === user.id ? t('announcements.reactions.you', { name: x.display_name }) : x.display_name}
                  </span>
                  <span className="shrink-0 text-xl" role="img" aria-label={t(`announcements.reactions.names.${x.emoji}`)}>
                    {x.emoji}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
};
