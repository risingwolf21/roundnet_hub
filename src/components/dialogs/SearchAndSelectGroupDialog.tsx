import { ListError, ListSectionHeader, ListSkeleton } from '@/components/list/ListParts';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { DialogProps } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { useGroups } from '@/tanstack/groups';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { Check, CornerDownRight, EyeOff, Search, SearchX, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

type BasePayload = {
  groupsToFilter: string[];
  selectedGroupId?: string | null;
  /** Only offer groups the user is a full member or admin of (e.g. creating events, which the database allows only there). */
  fullMemberOnly?: boolean;
};

const MEMBER_ROLES = ['admin', 'user', 'trial'];

const SearchAndSelectGroupDialog = ({
  open,
  onClose,
  payload: { groupsToFilter, selectedGroupId, fullMemberOnly },
}: DialogProps<BasePayload, Group | null>) => {
  const { t } = useTranslation();
  const { data: groups = [], isLoading, error, refetch } = useGroups();
  const [search, setSearch] = useState('');

  const query = search.trim().toLowerCase();
  const matching = groups
    .filter((group) => !groupsToFilter.includes(group.id))
    .filter((group) => !fullMemberOnly || group.user_group_role === 'admin' || group.user_group_role === 'user')
    .filter(
      (group) => !query || group.name.toLowerCase().includes(query) || group.description?.toLowerCase().includes(query)
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const mine = matching.filter((group) => group.user_group_role && MEMBER_ROLES.includes(group.user_group_role));
  const others = matching.filter((group) => !group.user_group_role || !MEMBER_ROLES.includes(group.user_group_role));

  const parentName = (group: GroupWithMyRole) =>
    group.parent_group ? groups.find((candidate) => candidate.id === group.parent_group)?.name : undefined;

  const renderGroup = (group: GroupWithMyRole) => {
    const selected = group.id === selectedGroupId;
    const parent = parentName(group);

    return (
      <Item
        key={group.id}
        variant="outline"
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        className={cn('cursor-pointer', selected && 'border-primary bg-primary/5')}
        onClick={() => onClose(group)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onClose(group);
          }
        }}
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
          {parent && (
            <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <CornerDownRight className="size-3.5 shrink-0" />
              <span className="truncate">{t('groups.subgroupOf', { group: parent })}</span>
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
          {selected && <Check className="size-5 text-primary" aria-label={t('groups.picker.selected')} />}
          {!selected && group.user_group_role === 'admin' && (
            <Badge variant="info">
              <ShieldCheck />
              {t('groups.admin')}
            </Badge>
          )}
          {!selected && group.user_group_role === 'trial' && <Badge variant="secondary">{t('groups.trial')}</Badge>}
          {!selected && group.user_group_role === 'joinRequested' && (
            <Badge variant="warning">{t('groups.requested')}</Badge>
          )}
        </ItemActions>
      </Item>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="fullscreen">
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">{t('groups.picker.title')}</DialogTitle>
        </DialogHeader>

        <div className="shrink-0 border-b bg-background px-3 py-2">
          <InputGroup>
            <InputGroupInput
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('common.searchPlaceholder')}
              aria-label={t('common.searchPlaceholder')}
              className="rounded-full"
            />
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
          </InputGroup>
        </div>

        <DialogBody className="gap-2 bg-muted/30 p-3 pb-safe-bottom">
          {isLoading && <ListSkeleton rows={5} />}

          {!isLoading && error && (
            <ListError
              title={t('groups.loadError')}
              description={t('groups.loadErrorDescription')}
              retryLabel={t('challenge.list.retry')}
              onRetry={() => refetch()}
            />
          )}

          {!isLoading && !error && matching.length === 0 && (
            <Empty className="mt-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchX />
                </EmptyMedia>
                <EmptyTitle>
                  {fullMemberOnly && !query ? t('groups.picker.noMemberGroups') : t('search.noGroups')}
                </EmptyTitle>
                <EmptyDescription>
                  {fullMemberOnly && !query
                    ? t('groups.picker.noMemberGroupsDescription')
                    : t('groups.picker.emptyDescription')}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}

          {!isLoading && !error && mine.length > 0 && (
            <section className="flex flex-col gap-2">
              <ListSectionHeader title={t('groups.myGroups')} count={mine.length} />
              {fullMemberOnly && (
                <p className="px-2 text-xs text-muted-foreground">{t('groups.picker.memberOnlyHint')}</p>
              )}
              {mine.map(renderGroup)}
            </section>
          )}

          {!isLoading && !error && others.length > 0 && (
            <section className="flex flex-col gap-2">
              <ListSectionHeader title={t('groups.picker.others')} count={others.length} />
              <p className="px-2 text-xs text-muted-foreground">{t('groups.picker.othersHint')}</p>
              {others.map(renderGroup)}
            </section>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
};

export default SearchAndSelectGroupDialog;
