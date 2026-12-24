import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { getInitials } from '@/utils';
import { SendHorizontal, X } from 'lucide-react';

/** One chat message (event chat, announcement comments). Replies go in as children. */
export const CommentMessage = ({
  name,
  avatarName,
  avatarUrl,
  text,
  createdAt,
  time,
  onOpenProfile,
  replyLabel,
  onReply,
  photos,
  reactions,
  actions,
  children,
}: {
  name: string | null;
  /** Name the avatar's initials come from. */
  avatarName: string;
  avatarUrl: string | null;
  text: string;
  createdAt: string;
  time: string;
  onOpenProfile: () => void;
  replyLabel?: string;
  onReply?: () => void;
  /** Shown under the text. */
  photos?: React.ReactNode;
  /** Shown next to the reply button. */
  reactions?: React.ReactNode;
  /** Extra buttons on the right, e.g. delete. */
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) => (
  <article className="flex gap-2.5">
    <button type="button" className="shrink-0 self-start" aria-label={name ?? ''} onClick={onOpenProfile}>
      <Avatar>
        <AvatarImage src={avatarUrl || ''} />
        <AvatarFallback className="bg-primary text-xs text-primary-foreground">
          {getInitials(avatarName)}
        </AvatarFallback>
      </Avatar>
    </button>
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="min-w-0 break-words text-sm font-semibold">{name}</p>
        <time className="shrink-0 text-xs text-muted-foreground" dateTime={createdAt}>
          {time}
        </time>
      </div>
      {text && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90">{text}</p>}
      {photos && <div className="my-1">{photos}</div>}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5">
        {reactions}
        {onReply && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn('text-muted-foreground', !reactions && '-ml-2')}
            onClick={onReply}
          >
            {replyLabel}
          </Button>
        )}
      </div>
      {children}
    </div>
    {actions && <div className="-mt-2 -mr-2 shrink-0">{actions}</div>}
  </article>
);

/** The message box under a chat, with the "replying to" line. Clears itself after sending. */
export const CommentComposer = ({
  id,
  placeholder,
  sendLabel,
  cancelReplyLabel,
  replyingTo,
  onCancelReply,
  onSubmit,
  pending,
  maxLength,
  photoButton,
  photoPreviews,
  canSendEmpty = false,
}: {
  id: string;
  placeholder: string;
  sendLabel: string;
  cancelReplyLabel: string;
  /** Text of the "replying to" line, or null when not replying. */
  replyingTo: string | null;
  onCancelReply: () => void;
  onSubmit: (text: string) => void;
  pending: boolean;
  maxLength?: number;
  /** Left of the field, in chats that take photos. */
  photoButton?: React.ReactNode;
  photoPreviews?: React.ReactNode;
  /** Allows sending without text, e.g. when photos are picked. */
  canSendEmpty?: boolean;
}) => {
  const submit = (formEvent: React.FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    const text = new FormData(formEvent.currentTarget).get('comment')?.toString() ?? '';
    if (!text && !canSendEmpty) return;
    onSubmit(text);
    formEvent.currentTarget.reset();
  };

  return (
    <Card size="sm">
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-2">
          {replyingTo && (
            <div className="flex items-center gap-2 rounded-lg bg-muted py-1 pr-1 pl-2.5">
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{replyingTo}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label={cancelReplyLabel}
                onClick={onCancelReply}
              >
                <X />
              </Button>
            </div>
          )}
          {photoPreviews}
          <div className="flex items-end gap-2">
            {photoButton}
            <label htmlFor={id} className="sr-only">
              {placeholder}
            </label>
            <Textarea
              id={id}
              name="comment"
              rows={1}
              placeholder={placeholder}
              maxLength={maxLength}
              className="min-h-11 max-h-32 flex-1 resize-none"
            />
            <Button type="submit" size="icon-lg" className="size-11 shrink-0" aria-label={sendLabel} disabled={pending}>
              <SendHorizontal />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
