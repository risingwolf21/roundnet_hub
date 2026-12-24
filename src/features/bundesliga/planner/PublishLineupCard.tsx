import { sideBar } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Has } from '@/hooks/useGrants';
import { errorReason } from '@/lib/userError';
import { cn } from '@/lib/utils';
import { Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { sameLineups } from '../lineup';
import { formatPublishedAt } from '../playerzone';
import type { PublishedLineup } from '../repository';
import type { Lineup } from '../types';
import { usePublishedLineup, usePublishLineup } from '../useBundesliga';

type PlannedLineups = {
  leagueId: number;
  teamId: string;
  /** Opponent team id → our lineup against them. */
  lineups: Record<string, Lineup>;
  /** One of the lineups breaks a rule. */
  hasErrors: boolean;
};

/**
 * Publishes this match day's lineups so the team's players see their games, and shows whether the plan
 * changed since. Captains only (bundesliga.captain).
 */
export const PublishLineupCard = ({
  groupId,
  ...planned
}: PlannedLineups & {
  /** The detected match-day group, or null when opponents were picked by hand. */
  groupId: string | null;
}) => {
  const { t } = useTranslation();
  return (
    <section className={cn('flex flex-col gap-3 rounded-xl border bg-card p-4', sideBar('primary'))}>
      <div className="text-sm font-semibold">{t('bundesliga.publish.title')}</div>
      <Has
        perm="bundesliga.captain"
        fallback={<p className="text-xs text-muted-foreground">{t('bundesliga.publish.noCaptain')}</p>}
      >
        {groupId ? (
          <PublishForMatchDay groupId={groupId} {...planned} />
        ) : (
          <p className="text-xs text-muted-foreground">{t('bundesliga.publish.noMatchDay')}</p>
        )}
      </Has>
    </section>
  );
};

const PublishForMatchDay = ({
  groupId,
  leagueId,
  teamId,
  lineups,
  hasErrors,
}: PlannedLineups & { groupId: string }) => {
  const { t } = useTranslation();
  const { data: published, isLoading } = usePublishedLineup(leagueId, groupId, teamId);
  const publish = usePublishLineup();
  const upToDate = !!published && sameLineups(lineups, published.lineups);

  const onPublish = () =>
    publish.mutate(
      { leagueId, groupId, teamId, lineups },
      {
        onSuccess: () => toast.success(t('bundesliga.publish.success')),
        onError: (error) => toast.error(t('bundesliga.publish.error', { error: errorReason(error) })),
      }
    );

  if (isLoading) return <Spinner />;
  return (
    <>
      <PublishState published={published ?? null} upToDate={upToDate} />
      <p className="text-xs text-muted-foreground">{t('bundesliga.publish.hint')}</p>
      {hasErrors && !upToDate && <p className="text-xs text-destructive">{t('bundesliga.publish.hasErrors')}</p>}
      <Button className="w-full" disabled={upToDate || publish.isPending} onClick={onPublish}>
        {publish.isPending ? <Spinner /> : <Send />}
        {published ? t('bundesliga.publish.publishChanges') : t('bundesliga.publish.publish')}
      </Button>
    </>
  );
};

/** "Published" with the time and whether the plan changed since, or "not published yet". */
const PublishState = ({ published, upToDate }: { published: PublishedLineup | null; upToDate: boolean }) => {
  const { t, i18n } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      {published ? (
        <>
          <Badge variant="success">{t('bundesliga.publish.published')}</Badge>
          <span>{formatPublishedAt(published.published_at, i18n.resolvedLanguage)}</span>
          {!upToDate && <Badge variant="warning">{t('bundesliga.publish.changed')}</Badge>}
        </>
      ) : (
        <Badge variant="secondary">{t('bundesliga.publish.notPublished')}</Badge>
      )}
    </div>
  );
};
