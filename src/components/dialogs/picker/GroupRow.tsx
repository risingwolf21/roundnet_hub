import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { onEnterOrSpace } from '@/lib/onEnterOrSpace';
import { cn } from '@/lib/utils';
import type { GroupWithMyRole } from '@/types/supabaseTypes';
import { Check, CornerDownRight, EyeOff, ShieldCheck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type Props = {
  group: GroupWithMyRole;
  /** The name of the group this one is a subgroup of. */
  parentName?: string;
  selected: boolean;
  onPick: () => void;
};

/** One group in the group picker. */
export const GroupRow = ({ group, parentName, selected, onPick }: Props) => {
  const { t } = useTranslation();
  return (
    <Item
      variant="outline"
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      className={cn('cursor-pointer', selected && 'border-primary bg-primary/5')}
      onClick={onPick}
      onKeyDown={onEnterOrSpace(onPick)}
    >
      <ItemMedia variant="icon">
        <Avatar
          className="flex size-11 flex-col items-center bg-[color:var(--group-color)]"
          style={{ '--group-color': group.color } as React.CSSProperties}
        >
          <div className="flex h-full flex-row items-center">
            <Users className="size-5" style={{ color: 'color-mix(in srgb, var(--group-color), white 70%)' }} />
          </div>
        </Avatar>
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="min-w-0">
          <span className="truncate">{group.name}</span>
        </ItemTitle>
        {parentName && (
          <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <CornerDownRight className="size-3.5 shrink-0" />
            <span className="truncate">{t('groups.subgroupOf', { group: parentName })}</span>
          </div>
        )}
        {group.description && <ItemDescription className="line-clamp-2">{group.description}</ItemDescription>}
        {group.access === 'hidden' && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">
              <EyeOff />
              {t('groups.access.hidden.title')}
            </Badge>
          </div>
        )}
      </ItemContent>
      <ItemActions>
        {selected ? (
          <Check className="size-5 text-primary" aria-label={t('groups.picker.selected')} />
        ) : (
          <MyRoleBadge role={group.user_group_role} />
        )}
      </ItemActions>
    </Item>
  );
};

/** Plain members get no badge: they are the normal case. */
const MyRoleBadge = ({ role }: { role: GroupWithMyRole['user_group_role'] }) => {
  const { t } = useTranslation();
  if (role === 'admin') {
    return (
      <Badge variant="info">
        <ShieldCheck />
        {t('groups.admin')}
      </Badge>
    );
  }
  if (role === 'trial') return <Badge variant="secondary">{t('groups.trial')}</Badge>;
  if (role === 'joinRequested') return <Badge variant="warning">{t('groups.requested')}</Badge>;
  return null;
};
