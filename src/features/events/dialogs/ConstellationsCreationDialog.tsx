import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { captureException } from '@sentry/react';
import { toast } from 'sonner';

import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DialogProps } from '@/contexts/DialogsProvider';
import { GamesRepository } from '@/repository/GamesRepository';
import { useEventMatches } from '@/tanstack/events';
import { EventsUserView } from '@/types/supabaseTypes';
import { ConstellationsBoard, fetchRoster, guestToRoster, RosterPlayer, saveRoundMatches } from './ConstellationsBoard';
import { Match, roundsFromGames } from './constellationGenerator';

type ConstellationCreationDialogProps = {
  users: { id: string; name: string }[];
  event: EventsUserView;
};

const Body = ({ children }: { children: ReactNode }) => <DialogBody className='bg-muted/30 p-0'>{children}</DialogBody>;
const Footer = ({ children }: { children: ReactNode }) => (
  <DialogFooter variant={'fullscreen'} className='flex-row gap-2'>{children}</DialogFooter>
);

export const ConstellationCreationDialog = ({
  payload,
  open,
  onClose,
}: DialogProps<ConstellationCreationDialogProps, null>) => {
  const { t } = useTranslation();
  const games = useEventMatches(payload.event.id);

  const [roster, setRoster] = useState<RosterPlayer[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  const loadRoster = async () => {
    setLoadError(false);
    try {
      const [attendees, eventGames] = await Promise.all([fetchRoster(payload.users), GamesRepository.fetchGamesForEvent(payload.event.id)]);
      const guests = guestsOfGames(eventGames, attendees);
      const hubIndexes = await GamesRepository.fetchHubIndexes(guests.map((g) => g.player));
      setRoster([...attendees, ...guests.map((g) => guestToRoster(g, hubIndexes))]);
    } catch (error) {
      captureException(error);
      setLoadError(true);
    }
  };

  useEffect(() => {
    loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload.users]);

  const history = useMemo(() => roundsFromGames(gamesToRounds(games.data ?? [])), [games.data]);

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of games.data ?? []) {
      for (const p of [g.a_player_1, g.a_player_2, g.b_player_1, g.b_player_2]) {
        if (p?.display_name) map.set(p.player, p.display_name);
      }
    }
    roster?.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [games.data, roster]);

  const saveRound = async (matches: Match[], rated: boolean) => {
    const number = history.length + 1;
    const { failed } = await saveRoundMatches(matches, { roster: roster ?? [], names, event: payload.event.id, rated });
    const { data } = await games.refetch();
    if (failed.length) toast.error(t('events.constellations.saveFailed', { count: failed.length, message: failed[0] }));
    else toast.success(t('events.constellations.roundSaved', { number }));
    return roundsFromGames(gamesToRounds(data ?? []));
  };

  const loading = (!roster && !loadError) || games.isPending;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant={'fullscreen'}>
        <DialogHeader variant={'appbar'}>
          <div className='flex min-w-0 flex-1 flex-col'>
            <DialogTitle>{t('events.constellations.title')}</DialogTitle>
            <DialogDescription className='truncate text-xs'>
              {t('events.constellations.subtitle', { title: payload.event.title, count: payload.users.length })}
            </DialogDescription>
          </div>
          <DialogClose />
        </DialogHeader>
        {/* Keep the board (and the round being built) when a live background reload fails. */}
        {roster && games.data !== undefined ? (
          <ConstellationsBoard
            roster={roster}
            onRosterChange={setRoster}
            history={history}
            names={names}
            savedRoundHint={() => t('events.constellations.savedRoundHint')}
            onSaveRound={saveRound}
            Body={Body}
            Footer={Footer}
          />
        ) : (
          <Body>
            <div className='mx-auto flex w-full max-w-3xl flex-col gap-3 p-3 pb-6'>
              {loading && <ListSkeleton rows={4} />}
              {(loadError || games.isError) && (
                <ListError
                  title={t('events.constellations.loadPlayersFailed')}
                  retryLabel={t('common.retry')}
                  onRetry={() => (loadError ? loadRoster() : games.refetch())}
                />
              )}
            </div>
          </Body>
        )}
      </DialogContent>
    </Dialog>
  );
};

function gamesToRounds(games: FullMatch[]): { created_at: string; teams: Match }[] {
  return games.map((g) => ({
    created_at: g.created_at,
    teams: [
      [g.a_player_1?.player ?? '', g.a_player_2?.player ?? ''],
      [g.b_player_1?.player ?? '', g.b_player_2?.player ?? ''],
    ],
  }));
}

/** Guests who already played in this training, so they come back into the list; they never join the attendance. */
function guestsOfGames(games: FullMatch[], roster: RosterPlayer[]) {
  const guests = new Map<string, NonNullable<FullMatch['a_player_1']>>();
  for (const g of games) {
    for (const p of [g.a_player_1, g.a_player_2, g.b_player_1, g.b_player_2]) {
      if (p && !p.linked_user_id && p.display_name && !roster.some((r) => r.id === p.player)) guests.set(p.player, p);
    }
  }
  return [...guests.values()];
}
