import { ListError, ListSectionHeader, ListSkeleton } from '@/components/list/ListParts';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { DialogProps } from '@/contexts/DialogsProvider';
import { useGroups } from '@/tanstack/groups';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { SearchX } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GroupRow } from './picker/GroupRow';
import { PickerDialog } from './picker/PickerDialog';

type BasePayload = {
  groupsToFilter: string[];
  selectedGroupId?: string | null;
  /** Only offer groups the user is a full member or admin of (e.g. creating events, which the database allows only there). */
  fullMemberOnly?: boolean;
};

const isFullMember = (group: GroupWithMyRole) => group.user_group_role === 'admin' || group.user_group_role === 'user';
const isMyGroup = (group: GroupWithMyRole) => isFullMember(group) || group.user_group_role === 'trial';

const matchesSearch = (group: GroupWithMyRole, query: string) =>
  group.name.toLowerCase().includes(query) || !!group.description?.toLowerCase().includes(query);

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
    .filter((group) => !fullMemberOnly || isFullMember(group))
    .filter((group) => matchesSearch(group, query))
    .sort((a, b) => a.name.localeCompare(b.name));
  const mine = matching.filter(isMyGroup);
  const others = matching.filter((group) => !isMyGroup(group));

  const groupRow = (group: GroupWithMyRole) => (
    <GroupRow
      key={group.id}
      group={group}
      parentName={groups.find((candidate) => candidate.id === group.parent_group)?.name}
      selected={group.id === selectedGroupId}
      onPick={() => onClose(group)}
    />
  );

  const list = () => {
    if (isLoading) return <ListSkeleton rows={5} />;
    if (error) {
      return (
        <ListError
          title={t('groups.loadError')}
          description={t('groups.loadErrorDescription')}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => refetch()}
        />
      );
    }
    if (matching.length === 0) return <NoGroups isMemberOfNone={!!fullMemberOnly && !query} />;
    return (
      <>
        {mine.length > 0 && (
          <GroupSection
            title={t('groups.myGroups')}
            count={mine.length}
            hint={fullMemberOnly && t('groups.picker.memberOnlyHint')}
          >
            {mine.map(groupRow)}
          </GroupSection>
        )}
        {others.length > 0 && (
          <GroupSection title={t('groups.picker.others')} count={others.length} hint={t('groups.picker.othersHint')}>
            {others.map(groupRow)}
          </GroupSection>
        )}
      </>
    );
  };

  return (
    <PickerDialog
      open={open}
      onCancel={() => onClose(null)}
      title={t('groups.picker.title')}
      search={search}
      onSearch={setSearch}
      searchPlaceholder={t('common.searchPlaceholder')}
    >
      {list()}
    </PickerDialog>
  );
};

export default SearchAndSelectGroupDialog;

type GroupSectionProps = { title: string; count: number; hint?: ReactNode; children: ReactNode };

const GroupSection = ({ title, count, hint, children }: GroupSectionProps) => (
  <section className="flex flex-col gap-2">
    <ListSectionHeader title={title} count={count} />
    {hint && <p className="px-2 text-xs text-muted-foreground">{hint}</p>}
    {children}
  </section>
);

const NoGroups = ({ isMemberOfNone }: { isMemberOfNone: boolean }) => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{isMemberOfNone ? t('groups.picker.noMemberGroups') : t('search.noGroups')}</EmptyTitle>
        <EmptyDescription>
          {isMemberOfNone ? t('groups.picker.noMemberGroupsDescription') : t('groups.picker.emptyDescription')}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};
