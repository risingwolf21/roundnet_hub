import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { useRankedMatches, useRanking } from '@/tanstack/games';
import { Trophy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';
import { GameHistoryDialog } from './dialogs/GameHistoryDialog';
import { FormArrow, RankingCategory, TierBadge } from './RankingParts';

type Entry = NonNullable<ReturnType<typeof useRanking>['data']>[number];

const MEDAL_CLASSES = ['bg-warning/20 text-warning-900', 'bg-muted text-foreground', 'bg-error/10 text-error-900'];

const PlayerAvatar = ({ entry, className }: { entry: Entry; className?: string }) => {
  const dialogs = useDialogs();
  return (
    <Avatar
      className={className}
      onClick={(event) => {
        if (!entry.linked_user_id) return;
        event.stopPropagation();
        dialogs.userProfile(entry.linked_user_id);
      }}
    >
      <AvatarImage src={entry.avatar_url || undefined} alt={entry.name || undefined} />
      <AvatarFallback>{entry.name ? entry.name[0] : 'U'}</AvatarFallback>
    </Avatar>
  );
};

const Podium = ({ entries, onOpen }: { entries: Entry[]; onOpen: (entry: Entry) => void }) => {
  // Visual order: 2nd, 1st, 3rd
  const order = [entries[1], entries[0], entries[2]];
  return (
    <div className="grid grid-cols-3 items-end gap-2">
      {order.map((entry) => {
        const place = Math.min(entry.position ?? 1, 3) - 1;
        const first = place === 0;
        return (
          <button
            key={entry.player_id}
            type="button"
            onClick={() => onOpen(entry)}
            aria-label={`${entry.position}. ${entry.name}`}
            className={cn(
              'flex min-w-0 flex-col items-center gap-1 rounded-xl border bg-card px-2 pb-3 pt-3 text-center transition-colors hover:bg-muted/50',
              first && 'pb-5 pt-4'
            )}
          >
            <div className="relative">
              <PlayerAvatar entry={entry} className={cn(first ? 'size-16' : 'size-12')} />
              <span
                className={cn(
                  'absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-card text-xs font-bold',
                  MEDAL_CLASSES[place]
                )}
              >
                {first ? <Trophy className="size-3.5" /> : entry.position}
              </span>
            </div>
            <span className="mt-1 w-full truncate text-sm font-semibold">{entry.name}</span>
            <span className="flex items-center gap-1">
              <TierBadge tier={entry.tier} />
              <FormArrow value={entry.form} />
            </span>
          </button>
        );
      })}
    </div>
  );
};

const PlayerRow = ({ entry, me, onOpen }: { entry: Entry; me: boolean; onOpen: (entry: Entry) => void }) => {
  const { t } = useTranslation();
  return (
    <Item variant="outline" className={cn(me && 'border-primary/40 bg-primary/5')} onClick={() => onOpen(entry)}>
      <div className="flex w-full items-center gap-3 py-0.5">
        {entry.ranked && (
          <span className="w-7 shrink-0 text-center text-base font-bold tabular-nums text-muted-foreground">
            {entry.position}
          </span>
        )}
        <PlayerAvatar entry={entry} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-medium">{entry.name}</span>
            {me && (
              <Badge variant="secondary" className="shrink-0">
                {t('games.list.you')}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            {t('games.leaderboard.matches', { count: entry.matches_played ?? 0 })}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <TierBadge tier={entry.tier} />
          <FormArrow value={entry.form} />
        </div>
      </div>
    </Item>
  );
};

const Leaderboard = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const { data: ranking = [], isLoading, error, refetch } = useRanking();
  const { data: rankedMatches = 5 } = useRankedMatches();

  const isMe = (entry: Entry) => entry.linked_user_id === user.id || entry.player_id === user.id;
  const mine = ranking.find(isMe);
  const [chosen, setCategory] = useState<RankingCategory | null>(null);
  const category: RankingCategory = chosen ?? (mine?.category === 'women' ? 'women' : 'open');

  const inCategory = ranking.filter((x) => x.category === category);
  const ranked = inCategory.filter((x) => x.ranked);
  const provisional = inCategory.filter((x) => !x.ranked);
  const mineHere = mine?.category === category ? mine : undefined;
  const showPodium = ranked.length >= 3;
  const podium = showPodium ? ranked.slice(0, 3) : [];
  const rest = ranked.slice(showPodium ? 3 : 0);

  const openHistory = (entry: Entry) => {
    if (entry.player_id && entry.name)
      dialogs.open(GameHistoryDialog, {
        player_id: entry.player_id,
        name: entry.name,
        rank: entry.ranked ? `#${entry.position}` : t('games.leaderboard.provisional'),
      });
  };

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('matches.leaderboard')} user={user} />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="flex flex-col gap-3 p-4">
            <SegmentedControl<RankingCategory>
              ariaLabel={t('games.ranking.category')}
              value={category}
              onChange={setCategory}
              options={[
                { value: 'open', label: t('games.ranking.open') },
                { value: 'women', label: t('games.ranking.women') },
              ]}
            />

            {isLoading && <ListSkeleton rows={6} />}

            {!isLoading && error && (
              <ListError
                title={t('games.leaderboard.loadError')}
                description={t('games.leaderboard.loadErrorDescription')}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetch()}
              />
            )}

            {!isLoading && !error && inCategory.length === 0 && (
              <Empty className="mt-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Trophy />
                  </EmptyMedia>
                  <EmptyTitle>{t('games.leaderboard.empty')}</EmptyTitle>
                  <EmptyDescription>{t('games.leaderboard.emptyDescription')}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}

            {!isLoading && !error && inCategory.length > 0 && (
              <>
                {mineHere?.ranked ? (
                  <Item
                    variant="outline"
                    className="border-primary/40 bg-primary/5"
                    onClick={() => openHistory(mineHere)}
                  >
                    <div className="flex w-full items-center gap-3">
                      <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg bg-primary text-primary-foreground">
                        <span className="text-[10px] uppercase leading-none opacity-80">
                          {t('games.leaderboard.rank')}
                        </span>
                        <span className="text-lg font-bold leading-tight">{mineHere.position}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{t('games.leaderboard.yourRank')}</div>
                        <div className="text-xs text-muted-foreground">
                          {t('games.ranking.ofRanked', { count: mineHere.ranked_count })}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <TierBadge tier={mineHere.tier} />
                        <FormArrow value={mineHere.form} />
                      </div>
                    </div>
                  </Item>
                ) : (
                  (mineHere || !mine) && (
                    <div className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                      {mineHere
                        ? t('games.ranking.provisionalHint', { count: rankedMatches })
                        : t('games.leaderboard.notRankedHint')}
                    </div>
                  )
                )}

                {showPodium && <Podium entries={podium} onOpen={openHistory} />}

                {rest.length > 0 && (
                  <section className="flex flex-col gap-2">
                    <ListSectionHeader title={t('matches.leaderboard')} count={ranked.length} className="px-0 pt-0" />
                    {rest.map((entry) => (
                      <PlayerRow key={entry.player_id} entry={entry} me={isMe(entry)} onOpen={openHistory} />
                    ))}
                  </section>
                )}

                {provisional.length > 0 && (
                  <section className="flex flex-col gap-2">
                    <ListSectionHeader
                      title={t('games.leaderboard.provisional')}
                      count={provisional.length}
                      className="px-0 pt-0"
                    />
                    <p className="text-xs text-muted-foreground">
                      {t('games.ranking.provisionalDescription', { count: rankedMatches })}
                    </p>
                    {provisional.map((entry) => (
                      <PlayerRow key={entry.player_id} entry={entry} me={isMe(entry)} onOpen={openHistory} />
                    ))}
                  </section>
                )}
              </>
            )}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default Leaderboard;
