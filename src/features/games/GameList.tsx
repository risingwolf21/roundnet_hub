import { ListError, ListSectionHeader, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useIsWide } from '@/hooks/use-mobile';
import { useMatches } from '@/tanstack/games';
import { intlFormatDistance, parseISO } from 'date-fns';
import { CircleCheck, Plus, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { GameRow } from './gameList/GameRow';
import { GameView, groupByDay, isInView, ListedGame, toListedGame } from './gameList/listedGames';
import ReportScore from './ReportScore';

/** All matches by day. `selectedId` marks the match open next to the list on wide screens. */
const GameList = ({ selectedId }: { selectedId?: string }) => {
  const isWide = useIsWide();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dialogs = useDialogs();
  const { user } = useGrants();
  const [view, setView] = useState<GameView>('all');

  const { data: matches, error: loadError, isLoading, refetch } = useMatches();
  // A failed live background reload keeps the list; only show the error when nothing is loaded.
  const error = matches === undefined ? loadError : null;

  const games = useMemo(() => (matches ?? []).map((match) => toListedGame(match, user.id)), [matches, user.id]);
  const visibleGames = games.filter((game) => isInView(game, view));

  const enterMatch = () => dialogs.open(ReportScore);

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('games.list.title')}
        user={user}
        actions={
          isWide && (
            <Button variant="ghost" size="icon-lg" aria-label={t('games.list.add')} onClick={enterMatch}>
              <Plus />
            </Button>
          )
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <div className="px-4 pt-3">
          <SegmentedControl<GameView>
            ariaLabel={t('games.list.title')}
            value={view}
            onChange={setView}
            options={[
              { value: 'all', label: t('games.list.tabAll') },
              { value: 'mine', label: t('games.list.tabMine') },
              {
                value: 'missing',
                label: t('games.list.tabMissing'),
                count: games.filter((game) => game.missingScores).length,
              },
            ]}
          />
        </div>
        <PullToRefresh onRefresh={() => refetch()}>
          <div
            className="flex flex-col gap-2 p-4 pt-2"
            style={{ paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))' }}
          >
            {isLoading && <ListSkeleton rows={5} />}
            {!isLoading && error && (
              <ListError
                title={t('games.list.loadError')}
                description={t('games.list.loadErrorDescription')}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetch()}
              />
            )}
            {!isLoading && !error && visibleGames.length === 0 && <NoGames view={view} />}
            {!isLoading &&
              !error &&
              groupByDay(visibleGames).map(({ day, games: gamesOfDay }) => (
                <GameDay
                  key={day}
                  day={day}
                  games={gamesOfDay}
                  selectedId={selectedId}
                  onOpen={(matchId) => navigate(`/matches/${matchId}`)}
                />
              ))}
          </div>
        </PullToRefresh>
        {/* Every player may enter their own matches (add_match_with_sets checks participation). */}
        {/* Wide screens show the button in the app bar instead, so it does not float over the open match. */}
        {!isWide && <FloatingAddButton onClick={enterMatch} />}
      </main>
    </div>
  );
};

const GameDay = ({
  day,
  games,
  selectedId,
  onOpen,
}: {
  day: string;
  games: ListedGame[];
  selectedId?: string;
  onOpen: (matchId: string | null) => void;
}) => {
  const { i18n } = useTranslation();
  return (
    <section className="flex w-full flex-col gap-2">
      <ListSectionHeader
        title={intlFormatDistance(parseISO(day), new Date(), { unit: 'day', locale: i18n.resolvedLanguage })}
        count={games.length}
      />
      {games.map((game) => (
        <GameRow
          key={game.match.match_id}
          game={game}
          selected={game.match.match_id === selectedId}
          onClick={() => onOpen(game.match.match_id)}
        />
      ))}
    </section>
  );
};

const NoGames = ({ view }: { view: GameView }) => {
  const { t } = useTranslation();
  const nothingMissing = view === 'missing';
  const description = {
    all: t('games.list.emptyDescription'),
    mine: t('games.list.emptyMine'),
    missing: t('games.list.noneMissingDescription'),
  };
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">{nothingMissing ? <CircleCheck /> : <SearchX />}</EmptyMedia>
        <EmptyTitle>{nothingMissing ? t('games.list.noneMissing') : t('games.list.empty')}</EmptyTitle>
        <EmptyDescription>{description[view]}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

const FloatingAddButton = ({ onClick }: { onClick: () => void }) => {
  const { t } = useTranslation();
  return (
    <div
      className="fixed right-[calc(1.5rem+env(safe-area-inset-right))] z-50"
      style={{ bottom: 'calc(1.5rem + max(var(--tab-bar, 0px), env(safe-area-inset-bottom)))' }}
    >
      <Button
        size="icon"
        className="h-14 w-14 rounded-full shadow-lg hover:shadow-xl bg-primary text-primary-foreground transition-all hover:-translate-y-1 active:translate-y-0 active:shadow-md"
        aria-label={t('games.list.add')}
        onClick={onClick}
      >
        <Plus className="h-6 w-6" />
      </Button>
    </div>
  );
};

export default GameList;
