import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { useGrants } from '@/features/auth/GrantsContext';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { UseQueryResult } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGroupRights } from './groupMembers';

export const GroupPageSkeleton = () => {
  const { user } = useGrants();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppBar className="!border-b !shadow-sm" title="" primaryAction="back" user={user} />
      <div className="flex flex-col gap-3 p-4">
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <ListSkeleton rows={4} />
      </div>
    </div>
  );
};

/** Shown when the group was deleted, can't be loaded or is hidden from the user. */
export const GroupNotFound = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useGrants();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppBar className="!border-b !shadow-sm" title={t('groups.group')} primaryAction="back" user={user} />
      <Empty className="mt-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AlertCircle className="text-destructive" />
          </EmptyMedia>
          <EmptyTitle>{t('groups.notFound')}</EmptyTitle>
          <EmptyDescription>{t('groups.notFoundDescription')}</EmptyDescription>
        </EmptyHeader>
        <Button onClick={() => navigate('/groups/list')} variant="outline">
          {t('groups.backToOverview')}
        </Button>
      </Empty>
    </div>
  );
};

/** Shows `children` once the members are loaded, and until then (or instead) why there are none to see. */
export const MembersGate = ({
  group,
  membersQuery,
  children,
}: {
  group: GroupWithMyRole;
  membersQuery: UseQueryResult<GroupUsers[]>;
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  const { canSeeMembers } = useGroupRights(group);

  if (!canSeeMembers) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{t('groups.membersHidden')}</p>
    );
  }
  if (membersQuery.isLoading) return <ListSkeleton rows={3} />;
  if (membersQuery.error) {
    return (
      <ListError
        title={t('groups.error')}
        description={t('groups.usersLoadError')}
        retryLabel={t('challenge.list.retry')}
        onRetry={() => membersQuery.refetch()}
      />
    );
  }
  return children;
};
