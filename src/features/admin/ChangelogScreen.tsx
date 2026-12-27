import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { Change, Release } from '@/repository/ChangelogRepository';
import { useChangelog } from '@/tanstack/admin';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';

/** What each app version brought, newest first. Only the newest one starts open. */
const ChangelogScreen = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: releases, isLoading, isError, refetch } = useChangelog();

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('browse.changelog')}
        primaryAction="back"
        navigateBackPath="/admin"
        user={user}
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">
            {isLoading && <ListSkeleton rows={6} />}
            {isError && !releases && (
              <ListError
                title={t('admin.changelog.loadError')}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetch()}
              />
            )}
            {releases?.map((release, index) => (
              <ReleaseCard key={release.version} release={release} defaultOpen={index === 0} />
            ))}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

const ReleaseCard = ({ release, defaultOpen }: { release: Release; defaultOpen: boolean }) => {
  const { t, i18n } = useTranslation();
  const releasedAt = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(release.releasedAt)
  );
  return (
    <Collapsible defaultOpen={defaultOpen} className="overflow-hidden rounded-xl border bg-card">
      <CollapsibleTrigger className="group flex w-full items-center gap-3 px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{release.version}</div>
          <div className="text-xs text-muted-foreground">{releasedAt}</div>
        </div>
        <Badge variant="secondary">{t('admin.changelog.changes', { count: release.changes.length })}</Badge>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        {release.changes.map((change) => (
          <ChangeRow key={change.prNumber} change={change} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
};

/** Opens the pull request on GitHub. */
const ChangeRow = ({ change }: { change: Change }) => (
  <a
    href={change.prUrl}
    target="_blank"
    rel="noreferrer"
    className="flex gap-3 border-t px-4 py-2.5 hover:bg-muted active:bg-muted"
  >
    <div className="min-w-0 flex-1 break-words">
      <div className="text-sm font-medium">{change.title}</div>
      {change.description && <div className="text-xs text-muted-foreground">{change.description}</div>}
    </div>
    <span className="shrink-0 text-xs leading-5 text-primary">#{change.prNumber}</span>
  </a>
);

export default ChangelogScreen;
