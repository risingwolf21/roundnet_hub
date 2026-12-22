import { sideBar } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Has } from '@/hooks/useGrants';
import { cn } from '@/lib/utils';
import { Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { sameLineups } from '../lineup';
import type { Lineup } from '../types';
import { usePublishedLineup, usePublishLineup } from '../useBundesliga';
import { errorReason } from '@/lib/userError';

/**
 * Planner: publish this match day's lineups so the team's players see their games. Shows whether
 * the current plan is published and whether it changed since. Captains only (bundesliga.captain).
 */
export function PublishLineupCard({
  leagueId,
  groupId,
  teamId,
  lineups,
  hasErrors,
}: {
  leagueId: number;
  /** The detected match-day group, or null when opponents were picked by hand. */
  groupId: string | null;
  teamId: string;
  lineups: Record<string, Lineup>;
  hasErrors: boolean;
}) {
  const { t, i18n } = useTranslation();
  const published = usePublishedLineup(leagueId, groupId, teamId);
  const publish = usePublishLineup();
  const upToDate = !!published.data && sameLineups(lineups, published.data.lineups);
  const publishedAt = published.data
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(published.data.published_at))
    : null;

  const onPublish = () =>
    groupId &&
    publish.mutate(
      { leagueId, groupId, teamId, lineups },
      {
        onSuccess: () => toast.success(t('bundesliga.publish.success')),
        onError: (e) => toast.error(t('bundesliga.publish.error', { error: errorReason(e) })),
      }
    );

  return (
    <section className={cn('flex flex-col gap-3 rounded-xl border bg-card p-4', sideBar('primary'))}>
      <div className="text-sm font-semibold">{t('bundesliga.publish.title')}</div>
      <Has
        perm="bundesliga.captain"
        fallback={<p className="text-xs text-muted-foreground">{t('bundesliga.publish.noCaptain')}</p>}
      >
        {!groupId ? (
          <p className="text-xs text-muted-foreground">{t('bundesliga.publish.noMatchDay')}</p>
        ) : published.isLoading ? (
          <Spinner />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {published.data ? (
                <>
                  <Badge variant="success">{t('bundesliga.publish.published')}</Badge>
                  <span>{publishedAt}</span>
                  {!upToDate && <Badge variant="warning">{t('bundesliga.publish.changed')}</Badge>}
                </>
              ) : (
                <Badge variant="secondary">{t('bundesliga.publish.notPublished')}</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{t('bundesliga.publish.hint')}</p>
            {hasErrors && !upToDate && <p className="text-xs text-destructive">{t('bundesliga.publish.hasErrors')}</p>}
            <Button className="w-full" disabled={upToDate || publish.isPending} onClick={onPublish}>
              {publish.isPending ? <Spinner /> : <Send />}
              {published.data ? t('bundesliga.publish.publishChanges') : t('bundesliga.publish.publish')}
            </Button>
          </>
        )}
      </Has>
    </section>
  );
}
