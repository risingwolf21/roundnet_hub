import { ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';

import { ListError, ListSkeleton } from '@/components/list/ListParts';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DialogProps } from '@/contexts/DialogsProvider';
import { GamesRepository } from '@/repository/GamesRepository';
import { useEventMatches } from '@/tanstack/events';
import { EventsUserView } from '@/types/supabaseTypes';
import { fetchRoster, guestToRoster, RosterPlayer } from './constellations/roster';
import { roundsFromGames } from './constellations/rounds';
import { saveRoundMatches } from './constellations/saveRoundMatches';
import { Match } from './constellations/types';
import { ConstellationsBoard } from './ConstellationsBoard';

type ConstellationCreationDialogProps = {
  users: { id: string; name: string }[];
  event: EventsUserView;
};

const Body = ({ children }: { children: ReactNode }) => <DialogBody className="bg-muted/30 p-0">{children}</DialogBody>;
const Footer = ({ children }: { children: ReactNode }) => (
  <DialogFooter variant={'fullscreen'} className="flex-row gap-2">
    {children}
  </DialogFooter>
);

export const ConstellationCreationDialog = ({
  payload,
  open,
  onClose,
}: DialogProps<ConstellationCreationDialogProps, null>) => {
  const { t } = useTranslation();
  const games = useEventMatches(payload.event.id);

  // The roster is built once from the attendees and the guests of the loaded games; edits (guests, indexes) stay local.
  const initialRoster = useQuery({
    queryKey: ['constellations', 'roster', payload.event.id, ...payload.users.map((user) => user.id)],
    enabled: games.data !== undefined,
    staleTime: Infinity,
    gcTime: 0,
    meta: { suppressErrorToast: true },
    queryFn: async () => {
      const attendees = await fetchRoster(payload.users);
      const guests = guestsOfGames(games.data ?? [], attendees);
      const hubIndexes = await GamesRepository.fetchHubIndexes(guests.map((guest) => guest.player));
      return [...attendees, ...guests.map((guest) => guestToRoster(guest, hubIndexes))];
    },
  });
  const [editedRoster, setRoster] = useState<RosterPlayer[] | null>(null);
  const roster = editedRoster ?? initialRoster.data ?? null;
  const loadError = initialRoster.isError;

  const history = useMemo(() => roundsFromGames(gamesToRounds(games.data ?? [])), [games.data]);

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of games.data ?? []) {
      for (const p of [g.a_player_1, g.a_player_2, g.b_player_1, g.b_player_2]) {
        if (p?.display_name) map.set(p.player, p.display_name);
      }
    }
    roster?.forEach((player) => map.set(player.id, player.name));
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
          <div className="flex min-w-0 flex-1 flex-col">
            <DialogTitle>{t('events.constellations.title')}</DialogTitle>
            <DialogDescription className="truncate text-xs">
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
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-3 pb-6">
              {loading && <ListSkeleton rows={4} />}
              {(loadError || games.isError) && (
                <ListError
                  title={t('events.constellations.loadPlayersFailed')}
                  retryLabel={t('common.retry')}
                  onRetry={() => (loadError ? initialRoster.refetch() : games.refetch())}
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
  return games.map((game) => ({
    created_at: game.created_at,
    teams: [
      [game.a_player_1?.player ?? '', game.a_player_2?.player ?? ''],
      [game.b_player_1?.player ?? '', game.b_player_2?.player ?? ''],
    ],
  }));
}

/** Guests who already played in this training, so they come back into the list; they never join the attendance. */
function guestsOfGames(games: FullMatch[], roster: RosterPlayer[]) {
  const guests = new Map<string, NonNullable<FullMatch['a_player_1']>>();
  for (const g of games) {
    for (const p of [g.a_player_1, g.a_player_2, g.b_player_1, g.b_player_2]) {
      if (p && !p.linked_user_id && p.display_name && !roster.some((player) => player.id === p.player))
        guests.set(p.player, p);
    }
  }
  return [...guests.values()];
}
