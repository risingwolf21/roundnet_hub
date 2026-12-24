import { GamesRepository } from '@/repository/GamesRepository';
import { captureException } from '@sentry/react';
import { firstName, RosterPlayer } from './roster';
import { Match, Team } from './types';

/** Saves each match of a round without sets, for the players to enter their scores; returns what was saved and why the rest failed. */
export async function saveRoundMatches(
  matches: Match[],
  {
    roster,
    names,
    event,
    rated,
  }: {
    roster: RosterPlayer[];
    /** Full names of players who may no longer be in the roster. */
    names: Map<string, string>;
    event?: string;
    rated: boolean;
  }
): Promise<{ saved: Match[]; failed: string[] }> {
  const fullName = (id: string) => roster.find((player) => player.id === id)?.name ?? names.get(id) ?? '';
  const toTeam = ([player1, player2]: Team) => ({
    name: `${firstName(fullName(player1))}/${firstName(fullName(player2))}`,
    player_1: player1,
    player_2: player2,
  });

  const saveMatch = async ([teamA, teamB]: Match) => {
    const ids = [...teamA, ...teamB];
    const newGuests = roster.filter((player) => player.guest && player.missing && ids.includes(player.id));
    await GamesRepository.reportScores({
      sets: [],
      team_a: toTeam(teamA),
      team_b: toTeam(teamB),
      event,
      rated,
      is_public: true,
      player_names: Object.fromEntries(ids.map((id) => [id, fullName(id)])),
      // Only players the match creates take these over: new guests with the gender and index set here.
      player_genders: Object.fromEntries(newGuests.map((guest) => [guest.id, guest.gender])),
      player_indexes: Object.fromEntries(newGuests.map((guest) => [guest.id, Math.round(guest.rating)])),
    });
  };

  const saved: Match[] = [];
  const failed: string[] = [];
  for (const match of matches) {
    try {
      await saveMatch(match);
      saved.push(match);
    } catch (error) {
      captureException(error, { extra: { match, eventId: event } });
      failed.push((error as Error).message);
    }
  }
  return { saved, failed };
}
