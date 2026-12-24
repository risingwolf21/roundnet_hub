import { ChevronRight, KeyRound, Plus, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { SplitView } from '@/components/layout/SplitView';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useIsWide } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import {
  useDirectGrantSummary,
  useGrantGroupPermissions,
  useGrantUserPermissions,
  useGroupFeatures,
  useGroupGrantCounts,
  useGroupPermissions,
  useRevokeGroupPermissions,
  useRevokeUserPermissions,
  useUserFeatures,
  useUserPermissions,
} from '@/tanstack/grants';
import { useGroups } from '@/tanstack/groups';
import { useGrants } from '../auth/GrantsContext';
import { GrantsEditor, GrantsEditorDialog, GrantsEditorProps, GroupResult } from './GrantsEditorDialog';

const CountBadges = ({ perms, feats }: { perms: number; feats: number }) => {
  const { t } = useTranslation();
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      <Badge variant={perms ? 'default' : 'secondary'}>{t('grants.permissionCount', { count: perms })}</Badge>
      <Badge variant={feats ? 'default' : 'secondary'}>{t('grants.featureCount', { count: feats })}</Badge>
    </div>
  );
};

/** What the wide screen panel edits; phones and tablets open the dialog instead. */
type Selection = { payload: GrantsEditorProps; save: (result: GroupResult) => Promise<void> };
type TabProps = { search: string; selectedId?: string; onSelect?: (selection: Selection) => void };

const matches = (search: string, ...values: (string | null | undefined)[]) =>
  !search || values.some((entry) => entry?.toLowerCase().includes(search.toLowerCase()));

const useSaveGrants = () => {
  const { t } = useTranslation();
  const grantGroup = useGrantGroupPermissions();
  const revokeGroup = useRevokeGroupPermissions();
  const grantUser = useGrantUserPermissions();
  const revokeUser = useRevokeUserPermissions();

  const run = async (jobs: Promise<unknown>[]) => {
    try {
      await Promise.all(jobs);
      toast.success(t('grants.updateSuccess'));
    } catch {
      toast.error(t('grants.updateError'));
    }
  };

  const hasGrants = (changes: GroupResult) => changes.grantPerm.length + changes.grantFeat.length > 0;
  const hasRevokes = (changes: GroupResult) => changes.revokePerm.length + changes.revokeFeat.length > 0;

  return {
    saveGroup: (changes: GroupResult, group: string) =>
      run([
        ...(hasGrants(changes)
          ? [grantGroup.mutateAsync({ group, perms: changes.grantPerm, feats: changes.grantFeat })]
          : []),
        ...(hasRevokes(changes)
          ? [revokeGroup.mutateAsync({ group, perms: changes.revokePerm, feats: changes.revokeFeat })]
          : []),
      ]),
    saveUser: (changes: GroupResult, user: string) =>
      run([
        ...(hasGrants(changes)
          ? [grantUser.mutateAsync({ user, perms: changes.grantPerm, feats: changes.grantFeat })]
          : []),
        ...(hasRevokes(changes)
          ? [revokeUser.mutateAsync({ user, perms: changes.revokePerm, feats: changes.revokeFeat })]
          : []),
      ]),
  };
};

const GroupTab = ({ search, selectedId, onSelect }: TabProps) => {
  const { t } = useTranslation();
  const { data: groups = [], refetch } = useGroups();
  const { data: counts } = useGroupGrantCounts();
  const dialogs = useDialogs();
  const { saveGroup } = useSaveGrants();

  const edit = async (group: Group) => {
    const payload: GrantsEditorProps = {
      title: group.name,
      id: group.id,
      kind: 'group',
      currentPermissions: useGroupPermissions,
      currentFeatures: useGroupFeatures,
    };
    if (onSelect) return onSelect({ payload, save: (result) => saveGroup(result, group.id) });
    const result = await dialogs.open(GrantsEditorDialog, payload);
    if (result) await saveGroup(result, group.id);
  };

  return (
    <TabsContent value="groups" className="m-0">
      <PullToRefresh onRefresh={refetch}>
        <div className="flex flex-col gap-2 px-2 pb-24">
          {groups
            .filter((group) => matches(search, group.name, group.description))
            .map((group) => {
              const c = counts?.[group.id] ?? { perms: 0, feats: 0 };
              return (
                <Item
                  variant="outline"
                  key={group.id}
                  aria-current={group.id === selectedId || undefined}
                  className={cn(group.id === selectedId && 'bg-primary/5 ring-1 ring-primary/40')}
                  onClick={() => edit(group)}
                >
                  <ItemMedia variant="icon">
                    <Users />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="truncate">{group.name}</ItemTitle>
                    {group.description && <ItemDescription className="truncate">{group.description}</ItemDescription>}
                    <CountBadges perms={c.perms} feats={c.feats} />
                  </ItemContent>
                  <ItemActions>
                    <ChevronRight />
                  </ItemActions>
                </Item>
              );
            })}
        </div>
      </PullToRefresh>
      <p className="px-4 pb-4 text-center text-xs text-muted-foreground">{t('grants.groupHint')}</p>
    </TabsContent>
  );
};

const UserTab = ({ search, selectedId, onSelect }: TabProps) => {
  const { t } = useTranslation();
  const { data: users = [], refetch } = useDirectGrantSummary();
  const dialogs = useDialogs();
  const { saveUser } = useSaveGrants();

  const edit = async (user: User) => {
    const payload: GrantsEditorProps = {
      title: user.name ?? t('grants.editUser', { name: '' }),
      id: user.id,
      kind: 'user',
      currentPermissions: useUserPermissions,
      currentFeatures: useUserFeatures,
    };
    if (onSelect) return onSelect({ payload, save: (result) => saveUser(result, user.id) });
    const result = await dialogs.open(GrantsEditorDialog, payload);
    if (result) await saveUser(result, user.id);
  };

  return (
    <TabsContent value="user" className="m-0">
      <PullToRefresh onRefresh={refetch}>
        <div className="flex flex-col gap-2 px-2 pb-24">
          {users
            .filter((user) => matches(search, user.user.name, user.user.email))
            .map(({ user, perms, feats }) => (
              <Item
                variant="outline"
                key={user.id}
                aria-current={user.id === selectedId || undefined}
                className={cn(user.id === selectedId && 'bg-primary/5 ring-1 ring-primary/40')}
                onClick={() => edit(user)}
              >
                <ItemMedia>
                  <Avatar className="mr-2">
                    <AvatarImage src={user.avatarUrl || undefined} alt={user.name || undefined} />
                    <AvatarFallback>{user.name ? user.name[0] : 'U'}</AvatarFallback>
                  </Avatar>
                </ItemMedia>
                <ItemContent>
                  <ItemTitle className="truncate">{user.name}</ItemTitle>
                  <ItemDescription className="truncate">{user.email}</ItemDescription>
                  <CountBadges perms={perms} feats={feats} />
                </ItemContent>
                <ItemActions>
                  <ChevronRight />
                </ItemActions>
              </Item>
            ))}
          {users.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
              <ShieldCheck className="size-8" />
              <p className="text-sm">{t('grants.noDirectUsers')}</p>
            </div>
          )}
        </div>
        <p className="px-4 pb-4 text-center text-xs text-muted-foreground">{t('grants.userHint')}</p>
        {/* Wide screens keep the button in the list pane so it does not cover the editor's save bar. */}
        <div
          className={
            onSelect
              ? 'sticky bottom-6 flex justify-end pr-4'
              : 'fixed right-[calc(1.5rem+env(safe-area-inset-right))] z-50'
          }
          style={
            onSelect ? undefined : { bottom: 'calc(1.5rem + max(var(--tab-bar, 0px), env(safe-area-inset-bottom)))' }
          }
        >
          <Button
            size="icon"
            className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg transition-all hover:-translate-y-1 hover:shadow-xl active:translate-y-0 active:shadow-md"
            onClick={async () => {
              const picked = await dialogs.selectSingleUser(users.map((user) => user.user.id));
              if (picked) await edit(picked);
            }}
          >
            <Plus className="size-6" />
          </Button>
        </div>
      </PullToRefresh>
    </TabsContent>
  );
};

const GrantsManager = () => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const { user } = useGrants();
  // Wide screens edit the selected group or user in a panel next to the list.
  const isWide = useIsWide();
  const [selection, setSelection] = useState<Selection | null>(null);
  const select = isWide ? setSelection : undefined;
  const selectedId = selection?.payload.id;

  const list = (
    <div>
      <AppBar
        primaryAction="back"
        navigateBackPath="/admin"
        searchValue={search}
        onSearchChange={setSearch}
        showSearch
        user={user}
      />
      <main className="pb-safe-bottom size-full flex-1">
        <Tabs defaultValue="groups" className="w-full">
          <TabsList className="grid !h-12 w-full grid-cols-2 rounded-none border-b bg-background shadow-sm">
            <TabsTrigger value="groups" className="h-10 data-[state=active]:bg-primary/5">
              {t('navigation.groups')}
            </TabsTrigger>
            <TabsTrigger value="user" className="h-10 data-[state=active]:bg-primary/5">
              {t('browse.user')}
            </TabsTrigger>
          </TabsList>
          <p className="px-4 py-3 text-sm text-muted-foreground">{t('grants.intro')}</p>
          <GroupTab search={search} selectedId={selectedId} onSelect={select} />
          <UserTab search={search} selectedId={selectedId} onSelect={select} />
        </Tabs>
      </main>
    </div>
  );

  if (!isWide) return list;

  return (
    <SplitView
      list={list}
      detail={
        selection ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <AppBar title={selection.payload.title} primaryAction={null} />
            <GrantsEditor
              key={selection.payload.id}
              payload={selection.payload}
              onSave={selection.save}
              onCancel={() => setSelection(null)}
            />
          </div>
        ) : (
          <Empty className="m-auto">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <KeyRound />
              </EmptyMedia>
              <EmptyTitle>{t('grants.noneSelected')}</EmptyTitle>
              <EmptyDescription>{t('grants.noneSelectedDescription')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )
      }
    />
  );
};

export default GrantsManager;
