import { CommentComposer, CommentMessage } from '@/components/comments/CommentParts';
import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { Announcement, AnnouncementComment } from '@/repository/AnnouncementRepository';
import {
  useAddAnnouncementComment,
  useAnnouncementComments,
  useDeleteAnnouncementComment,
} from '@/tanstack/announcements';
import { MessageSquare, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

const COMMENT_MAX = 2000;

const nameOf = (c: AnnouncementComment) => c.user.displayName || c.user.name;

/** Comments under an announcement, like the event chat with one reply level. */
export const AnnouncementComments = ({ announcement }: { announcement: Announcement }) => {
  const { t, i18n } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const { data: threads = [], isLoading, error, refetch } = useAnnouncementComments(announcement.id);
  const add = useAddAnnouncementComment(announcement.id);
  const remove = useDeleteAnnouncementComment();
  const [replyingTo, setReplyingTo] = useState<AnnouncementComment | null>(null);

  const open = announcement.comments_enabled;
  const count = threads.reduce((n, x) => n + 1 + x.replies.length, 0);
  const timeFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  const submit = (text: string) => {
    const comment = text.trim();
    if (!comment) return;
    add.mutate({ comment, replyTo: replyingTo?.id ?? null }, { onSuccess: () => setReplyingTo(null) });
  };

  const handleDelete = async (c: AnnouncementComment) => {
    if (
      !(await dialogs.confirm(t('announcements.comments.deleteConfirm'), {
        message: t('announcements.comments.deleteDescription'),
      }))
    )
      return;
    remove.mutate(c.id, { onSuccess: () => toast.success(t('announcements.comments.deleted')) });
  };

  const message = (c: AnnouncementComment, onReply?: () => void, children?: React.ReactNode) => (
    <CommentMessage
      key={c.id}
      name={nameOf(c)}
      avatarName={nameOf(c)}
      avatarUrl={c.user.avatarUrl}
      text={c.comment}
      createdAt={c.created_at}
      time={timeFormat.format(new Date(c.created_at))}
      onOpenProfile={() => dialogs.userProfile(c.user.id)}
      replyLabel={t('announcements.comments.reply')}
      onReply={onReply}
      actions={
        (c.user.id === user.id || announcement.can_manage) && (
          <Button
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground"
            aria-label={t('announcements.comments.delete')}
            disabled={remove.isPending && remove.variables === c.id}
            onClick={() => handleDelete(c)}
          >
            <Trash2 />
          </Button>
        )
      }
    >
      {children}
    </CommentMessage>
  );

  return (
    <section className="flex flex-col gap-3" aria-labelledby="announcement-comments-title">
      <h2 id="announcement-comments-title" className="px-1 text-sm font-semibold">
        {t('announcements.comments.title')}
        {count > 0 && <span className="text-muted-foreground"> · {count}</span>}
      </h2>

      {isLoading && <ListSkeleton rows={2} />}
      {error && (
        <ListError
          title={t('announcements.comments.loadError')}
          description={error.message}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => refetch()}
        />
      )}
      {!isLoading && !error && (
        <Card>
          <CardContent className="flex flex-col gap-4">
            {threads.length > 0 ? (
              threads.map((thread, i) => (
                <div key={thread.id} className={i > 0 ? 'border-t pt-4' : undefined}>
                  {message(
                    thread,
                    open ? () => setReplyingTo(thread) : undefined,
                    thread.replies.length > 0 && (
                      <div className="mt-2 flex flex-col gap-3 border-l-2 pl-3">
                        {thread.replies.map((reply) => message(reply))}
                      </div>
                    )
                  )}
                </div>
              ))
            ) : (
              <Empty className="p-4">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <MessageSquare />
                  </EmptyMedia>
                  <EmptyTitle>{t('announcements.comments.emptyTitle')}</EmptyTitle>
                  {open && <EmptyDescription>{t('announcements.comments.emptyDescription')}</EmptyDescription>}
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </Card>
      )}

      {open ? (
        <CommentComposer
          id="announcement-comment"
          placeholder={t('announcements.comments.placeholder')}
          sendLabel={t('announcements.comments.send')}
          cancelReplyLabel={t('announcements.comments.cancelReply')}
          replyingTo={replyingTo && t('announcements.comments.replyTo', { name: nameOf(replyingTo) })}
          onCancelReply={() => setReplyingTo(null)}
          onSubmit={submit}
          pending={add.isPending}
          maxLength={COMMENT_MAX}
        />
      ) : (
        <p className="px-1 text-center text-xs text-muted-foreground">{t('announcements.comments.off')}</p>
      )}
    </section>
  );
};
