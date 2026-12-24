import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { onEnterOrSpace } from '@/lib/onEnterOrSpace';
import { cn } from '@/lib/utils';
import { getInitials } from '@/utils';
import type { ReactNode } from 'react';

type Props = {
  name: string;
  avatarUrl?: string | null;
  description?: ReactNode;
  /** With several people to pick, the row is a checkbox instead of a button. */
  multiple: boolean;
  selected: boolean;
  onPick: () => void;
};

/** One user or guest in the user picker. */
export const PersonRow = ({ name, avatarUrl, description, multiple, selected, onPick }: Props) => (
  <Item
    variant="outline"
    role={multiple ? 'checkbox' : 'button'}
    aria-checked={multiple ? selected : undefined}
    tabIndex={0}
    className={cn('cursor-pointer', selected && 'border-primary bg-primary/5')}
    onClick={onPick}
    onKeyDown={onEnterOrSpace(onPick)}
  >
    <ItemMedia>
      <Avatar className="size-11">
        {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
        <AvatarFallback>{getInitials(name).slice(0, 2)}</AvatarFallback>
      </Avatar>
    </ItemMedia>
    <ItemContent>
      <ItemTitle className="min-w-0">
        <span className="truncate">{name}</span>
      </ItemTitle>
      {description}
    </ItemContent>
    {multiple && (
      <ItemActions>
        <Checkbox checked={selected} tabIndex={-1} aria-hidden className="pointer-events-none size-5" />
      </ItemActions>
    )}
  </Item>
);

export const EmailLine = ({ email }: { email: string }) => (
  <ItemDescription className="line-clamp-1 break-all">{email}</ItemDescription>
);
