import { CommentComposer, CommentMessage } from '@/components/comments/CommentParts';
import { Card, CardContent } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { TabsContent } from '@/components/ui/tabs';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { ToggleRow } from '@/features/events/dialogs/EventFormParts';
import { useAddCommentMutation } from '@/tanstack/events';
import { useNotificationTags, useUpdateNotificationPreferences } from '@/tanstack/notifications';
import { eventInThePast, EventsUserView, FullComment } from '@/types/supabaseTypes';
import { MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

const Message = ({
  comment,
  time,
  onOpenProfile,
  onReply,
  children,
}: {
  comment: FullComment;
  time: string;
  onOpenProfile: () => void;
  onReply?: () => void;
  children?: React.ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <CommentMessage
      name={comment.displayName ?? comment.user.name ?? ''}
      avatarName={comment.user.name ?? 'User'}
      avatarUrl={comment.user.avatarUrl}
      text={comment.comment}
      createdAt={comment.created_at}
      time={time}
      onOpenProfile={onOpenProfile}
      replyLabel={t('events.reply')}
      onReply={onReply}
    >
      {children}
    </CommentMessage>
  );
};

const COMMENT_TOPIC = 'event.comment.created';

/** Push for new comments in every event of this series; falls back to the global setting. */
const SeriesCommentsSwitch = ({ seriesId, user }: { seriesId: string; user: User }) => {
  const { t } = useTranslation();
  const { data: prefs = [], isLoading } = useNotificationTags(user);
  const updatePreference = useUpdateNotificationPreferences(user);
  if (isLoading) return null;

  const pref =
    prefs.findLast(
      (preference) =>
        preference.topic === COMMENT_TOPIC &&
        preference.scope_type === 'event_series' &&
        preference.scope_id === seriesId
    ) ?? prefs.findLast((preference) => preference.topic === COMMENT_TOPIC && !preference.scope_id);
  const enabled = pref?.enabled ?? true;

  const change = (value: boolean) =>
    updatePreference.mutate(
      { topic: COMMENT_TOPIC, enabled: value, scopeType: 'event_series', scopeId: seriesId },
      {
        onSuccess: () =>
          toast.success(t(value ? 'events.commentsTab.seriesPushOn' : 'events.commentsTab.seriesPushOff')),
        onError: () => toast.error(t('events.commentsTab.seriesPushError')),
      }
    );

  return (
    <Card size="sm">
      <CardContent>
        <ToggleRow
          id="series-comment-push"
          title={t('events.commentsTab.seriesPush')}
          description={t('events.commentsTab.seriesPushHint')}
          checked={enabled}
          onCheckedChange={change}
        />
      </CardContent>
    </Card>
  );
};

const CommentsTab = ({
  event,
  user,
  comments,
  readOnly = false,
}: {
  event: EventsUserView;
  user: User;
  comments: FullComment[];
  readOnly?: boolean;
}) => {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const addCommentMutation = useAddCommentMutation(user);
  const { hasPerm } = useGrants();
  const [replyingTo, setReplyingTo] = useState<FullComment | null>(null);

  const isOver = eventInThePast(event);
  const canComment = !readOnly && !isOver && hasPerm('event.comment');
  const timeFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const time = (comment: FullComment) => timeFormat.format(new Date(comment.created_at));

  const submit = (commentValue: string) =>
    addCommentMutation.mutate(
      { event, comment: commentValue, reply_to: replyingTo },
      {
        onSuccess: () => {
          setReplyingTo(null);
        },
        onError: () => {
          toast.error(t('events.commentsTab.addError'));
        },
      }
    );

  return (
    <TabsContent value="comments" className="m-0 flex flex-col gap-3">
      <Card>
        <CardContent className="flex flex-col gap-4">
          {comments.length > 0 ? (
            comments.map((comment, index) => (
              <div key={comment.id} className={index > 0 ? 'border-t pt-4' : undefined}>
                <Message
                  comment={comment}
                  time={time(comment)}
                  onOpenProfile={() => dialogs.userProfile(comment.user.id)}
                  onReply={canComment ? () => setReplyingTo(comment) : undefined}
                >
                  {comment.replies.length > 0 && (
                    <div className="mt-2 flex flex-col gap-3 border-l-2 pl-3">
                      {comment.replies.map((reply) => (
                        <Message
                          key={reply.id}
                          comment={reply}
                          time={time(reply)}
                          onOpenProfile={() => dialogs.userProfile(reply.user.id)}
                        />
                      ))}
                    </div>
                  )}
                </Message>
              </div>
            ))
          ) : (
            <Empty className="p-4">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MessageSquare />
                </EmptyMedia>
                <EmptyTitle>{t('events.commentsTab.emptyTitle')}</EmptyTitle>
                <EmptyDescription>{t('events.commentsTab.emptyDescription')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>

      {canComment && (
        <CommentComposer
          id="comment"
          placeholder={t('events.commentsTab.placeholder')}
          sendLabel={t('events.commentsTab.send')}
          cancelReplyLabel={t('events.commentsTab.cancelReply')}
          replyingTo={
            replyingTo && t('events.replyTo', { name: replyingTo.user?.displayName || replyingTo.user?.name })
          }
          onCancelReply={() => setReplyingTo(null)}
          onSubmit={submit}
          pending={addCommentMutation.isPending}
        />
      )}

      {!readOnly && isOver && (
        <p className="px-1 text-center text-xs text-muted-foreground">{t('events.commentsTab.closed')}</p>
      )}

      {!readOnly && event.series_id && <SeriesCommentsSwitch seriesId={event.series_id} user={user} />}
    </TabsContent>
  );
};

export default CommentsTab;
