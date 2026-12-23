import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useRankedMatches, useRanking } from '@/tanstack/games';
import { Trophy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';
import { GameHistoryDialog } from './dialogs/GameHistoryDialog';
import { MyRank } from './leaderboard/MyRank';
import { Podium } from './leaderboard/Podium';
import { isEntryOf, RankingEntry } from './leaderboard/ranking';
import { RankingRow } from './leaderboard/RankingRow';
import { RankingCategory } from './RankingParts';

const PODIUM_SIZE = 3;

/** /matches/leaderboard: the ranking of one category. A tap on a player shows their matches. */
const Leaderboard = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: ranking = [], isLoading, error, refetch } = useRanking();

  const myEntry = ranking.find((entry) => isEntryOf(entry, user.id));
  const [chosenCategory, setChosenCategory] = useState<RankingCategory | null>(null);
  const myCategory: RankingCategory = myEntry?.category === 'women' ? 'women' : 'open';
  const category = chosenCategory ?? myCategory;
  const entries = ranking.filter((entry) => entry.category === category);

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('matches.leaderboard')} user={user} />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="flex flex-col gap-3 p-4">
            <SegmentedControl<RankingCategory>
              ariaLabel={t('games.ranking.category')}
              value={category}
              onChange={setChosenCategory}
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
            {!isLoading && !error && entries.length === 0 && <EmptyRanking />}
            {!isLoading && !error && entries.length > 0 && <CategoryRanking entries={entries} myEntry={myEntry} />}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

/** The own rank, the podium, everyone else, and at the end the players without a rank. */
const CategoryRanking = ({ entries, myEntry }: { entries: RankingEntry[]; myEntry?: RankingEntry }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { data: rankedMatches = 5 } = useRankedMatches();

  const ranked = entries.filter((entry) => entry.ranked);
  const provisional = entries.filter((entry) => !entry.ranked);
  const hasPodium = ranked.length >= PODIUM_SIZE;
  const belowPodium = hasPodium ? ranked.slice(PODIUM_SIZE) : ranked;
  const myEntryHere = entries.find((entry) => entry === myEntry);

  const openHistory = (entry: RankingEntry) => {
    if (!entry.player_id || !entry.name) return;
    dialogs.open(GameHistoryDialog, {
      player_id: entry.player_id,
      name: entry.name,
      rank: entry.ranked ? `#${entry.position}` : t('games.leaderboard.provisional'),
    });
  };

  return (
    <>
      {myEntryHere?.ranked && <MyRank entry={myEntryHere} onClick={() => openHistory(myEntryHere)} />}
      {myEntryHere && !myEntryHere.ranked && (
        <Hint>{t('games.ranking.provisionalHint', { count: rankedMatches })}</Hint>
      )}
      {!myEntry && <Hint>{t('games.leaderboard.notRankedHint')}</Hint>}

      {hasPodium && <Podium entries={ranked} onOpen={openHistory} />}

      {belowPodium.length > 0 && (
        <section className="flex flex-col gap-2">
          <ListSectionHeader title={t('matches.leaderboard')} count={ranked.length} className="px-0 pt-0" />
          {belowPodium.map((entry) => (
            <RankingRow key={entry.player_id} entry={entry} onClick={() => openHistory(entry)} />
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
            <RankingRow key={entry.player_id} entry={entry} onClick={() => openHistory(entry)} />
          ))}
        </section>
      )}
    </>
  );
};

const Hint = ({ children }: { children: string }) => (
  <div className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{children}</div>
);

const EmptyRanking = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Trophy />
        </EmptyMedia>
        <EmptyTitle>{t('games.leaderboard.empty')}</EmptyTitle>
        <EmptyDescription>{t('games.leaderboard.emptyDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

export default Leaderboard;
