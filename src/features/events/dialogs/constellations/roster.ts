import { DEFAULT_START_INDEX } from '@/lib/startLevels';
import { GamesRepository, userIdOfPlayer } from '@/repository/GamesRepository';

export type RosterPlayer = {
  /** Player id; for users without a player yet their user id, for typed-in guests a new id (the match RPC then creates the player). */
  id: string;
  name: string;
  /** The Hub index (named like the generator's input; also kept in sessions stored on the device). */
  rating: number;
  /** The real Hub index, when the player has one; `rating` differs from it once changed for this session. */
  hubIndex?: number;
  gender: string;
  /** No player data yet (starts at DEFAULT_START_INDEX); for a new guest, `rating` becomes their start index. */
  missing: boolean;
  /** No app account: typed in or taken over from an earlier game. */
  guest?: boolean;
  active: boolean;
  mustPlay: boolean;
};

/** Players of the given users, rated by their Hub index; users without player data start at the default index. */
export async function fetchRoster(users: { id: string; name: string }[]): Promise<RosterPlayer[]> {
  const players = await GamesRepository.fetchPlayersOfUsers(users.map((user) => user.id));
  const hubIndexes = await GamesRepository.fetchHubIndexes(players.map((player) => player.player));
  return users
    .map((user) => {
      const player = players.find((candidate) => userIdOfPlayer(candidate) === user.id);
      const hubIndex = player && hubIndexes.get(player.player);
      return {
        id: player?.player ?? user.id,
        name: user.name,
        rating: hubIndex ?? DEFAULT_START_INDEX,
        hubIndex,
        gender: player?.gender ?? 'm',
        missing: !player,
        active: true,
        mustPlay: false,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Guests who already played and are not in the roster yet. */
export const fetchGuestsNotIn = async (roster: RosterPlayer[]): Promise<RosterPlayer[]> => {
  const allGuests = await GamesRepository.fetchGuestPlayers();
  const guests = allGuests.filter((guest) => !roster.some((player) => player.id === guest.player));
  const hubIndexes = await GamesRepository.fetchHubIndexes(guests.map((guest) => guest.player));
  return guests.map((guest) => guestToRoster(guest, hubIndexes));
};

/** A guest player (no app account) who already played, with their Hub index. */
export const guestToRoster = (
  guest: { player: string; display_name: string | null; gender: string | null },
  hubIndexes: Map<string, number>
): RosterPlayer => ({
  id: guest.player,
  name: guest.display_name ?? '',
  rating: hubIndexes.get(guest.player) ?? DEFAULT_START_INDEX,
  hubIndex: hubIndexes.get(guest.player),
  gender: guest.gender ?? 'm',
  missing: false,
  guest: true,
  active: true,
  mustPlay: false,
});

export const MAX_INDEX = 3000;

/** A typed index: a whole number from 0 to MAX_INDEX, else null. */
export const parseIndex = (text: string) => {
  const index = Number(text);
  const isValid = text.trim() !== '' && Number.isInteger(index) && index >= 0 && index <= MAX_INDEX;
  return isValid ? index : null;
};

export const firstName = (name: string) => name.split(' ')[0];

/** The longest name that still fits next to another one in a match on a phone. */
const MAX_NAME_LENGTH = 16;

/** Full name; longer ones as first name + initial of the last name ("Lena van der Berg" → "Lena v."). */
export const displayName = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return name.length > MAX_NAME_LENGTH && rest.length ? `${first} ${rest[0][0]}.` : name;
};
