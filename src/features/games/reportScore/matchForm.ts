import type { StartLevel } from '@/lib/startLevels';
import type { useCreateMatch } from '@/tanstack/games';
import { TFunction } from 'i18next';
import { createSet } from '../setsForm';
import type { SpeziPoints } from '../SpeziFields';
import { nameOf, SelectablePlayer } from './player';

export type PlayerSlot = 'player1a' | 'player2a' | 'player1b' | 'player2b';

/** What is entered in the form for a new match. */
export type MatchForm = {
  players: Record<PlayerSlot, SelectablePlayer | null>;
  sets: MatchSet[];
  speziEnabled: boolean;
  spezi: SpeziPoints;
  isRated: boolean;
  isPublic: boolean;
};

export const NO_SPEZI_POINTS: SpeziPoints = { a: '', b: '', setAwarded: false };

export const createMatchForm = (): MatchForm => ({
  players: { player1a: null, player2a: null, player1b: null, player2b: null },
  sets: [createSet('', 1)],
  speziEnabled: false,
  spezi: NO_SPEZI_POINTS,
  isRated: true,
  isPublic: true,
});

const SLOTS: { slot: PlayerSlot; player: number; team: string }[] = [
  { slot: 'player1a', player: 1, team: 'A' },
  { slot: 'player2a', player: 2, team: 'A' },
  { slot: 'player1b', player: 1, team: 'B' },
  { slot: 'player2b', player: 2, team: 'B' },
];

/** The message for the first thing that is missing; null when the match can be saved. */
export const findProblem = ({ players, sets }: MatchForm, t: TFunction): string | null => {
  const missing = SLOTS.find(({ slot }) => !players[slot]);
  if (missing) return t('games.report.playerMissing', { player: missing.player, team: missing.team });

  if (sets.length === 0) return t('games.report.noSets');
  for (const { team_a_score, team_b_score, set_number } of sets) {
    if (team_a_score === 0 && team_b_score === 0) return t('games.report.scoresNeeded', { set: set_number });
    if (team_a_score === team_b_score) return t('games.report.noDraw', { set: set_number });
  }
  return null;
};

type NewMatch = Parameters<ReturnType<typeof useCreateMatch>['mutate']>[0];

/** The match as it is saved. Only for a form without a problem, so all four players are there. */
export const toNewMatch = (form: MatchForm, createdBy: string, event?: string): NewMatch => {
  const player1a = toParticipant(form.players.player1a!);
  const player2a = toParticipant(form.players.player2a!);
  const player1b = toParticipant(form.players.player1b!);
  const player2b = toParticipant(form.players.player2b!);
  const everyone = [player1a, player2a, player1b, player2b];

  return {
    sets: form.sets,
    team_a: toTeam(player1a, player2a),
    team_b: toTeam(player1b, player2b),
    rating_enabled: form.isRated,
    is_public: form.isPublic,
    created_by: createdBy,
    playerNamesMapping: Object.fromEntries(everyone.map(({ id, name }) => [id, name])),
    event,
    spezi_set: toSpeziSet(form.spezi),
  };
};

type Participant = { id: string; name: string; level: StartLevel | null };

const toParticipant = (player: SelectablePlayer): Participant => {
  if ('name' in player) {
    // The player id, not the user id: they differ for accounts created since the random-player-id change (linked via
    // linked_user_id). A user without a player row gets one from add_match_with_sets.
    return { id: player.player ?? player.id, name: player.name, level: null };
  }
  // The level is only used when the guest is new (the start level of their Hub index).
  return { id: player.player, name: nameOf(player) || 'Unbekannt', level: player.start_level as StartLevel | null };
};

const toTeam = (player1: Participant, player2: Participant) => ({
  name: `${lastName(player1.name)}/${lastName(player2.name)}`,
  player_1: player1.id,
  player_1_level: player1.level,
  player_2: player2.id,
  player_2_level: player2.level,
});

const lastName = (fullName: string) => fullName.trim().split(' ').pop() || fullName;

/** Null without points; one empty input counts as 0. */
const toSpeziSet = ({ a, b, setAwarded }: SpeziPoints) => {
  if (a === '' && b === '') return null;
  return { team_a_score: parseInt(a || '0', 10), team_b_score: parseInt(b || '0', 10), set_awarded: setAwarded };
};
