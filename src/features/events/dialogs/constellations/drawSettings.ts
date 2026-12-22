import { generateRound } from './generateRound';
import { RosterPlayer } from './roster';
import { Draw, Level, Match, Team } from './types';

/** The rules a trainer can set for the next round. A rule that is switched off keeps its value for later. */
export type Settings = {
  level: Level;
  satOutMustPlay: boolean;
  genderRule: boolean;
  genderMode: 'mixed' | 'separate';
  fixedTeamsOn: boolean;
  fixedTeams: Team[];
  opponentsOn: boolean;
  opponents: Team[];
  courtLimitOn: boolean;
  maxCourts: number;
  /** The matches won't count for the index. Only matters for saving, not for the draw. */
  unrated: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  level: 'homogeneous',
  satOutMustPlay: true,
  genderRule: false,
  genderMode: 'mixed',
  fixedTeamsOn: false,
  fixedTeams: [],
  opponentsOn: false,
  opponents: [],
  courtLimitOn: false,
  maxCourts: 1,
  unrated: false,
};

/** A pair can be fixed opponents unless both are in fixed teams (teammates included). */
export const canBeOpponents = (a: string, b: string, fixedTeams: Team[]) => {
  const teamedIds = new Set(fixedTeams.flat());
  return a !== b && !(teamedIds.has(a) && teamedIds.has(b));
};

export type RoundInput = {
  roster: RosterPlayer[];
  settings: Settings;
  /** Saved rounds, oldest first. */
  history: Match[][];
  /** Matches to keep as they are, as long as all their players still play. */
  pinned: Match[];
};

/** Draws a new round; also returns which pinned matches could be kept. */
export const drawRound = ({ roster, settings, history, pinned }: RoundInput): { draw: Draw; pinned: Match[] } => {
  const active = roster.filter((player) => player.active);
  const activeIds = new Set(active.map((player) => player.id));
  const maxCourts = settings.courtLimitOn ? settings.maxCourts : undefined;
  const keptMatches = pinned.filter((match) => match.flat().every((id) => activeIds.has(id))).slice(0, maxCourts);

  const lastRoundIds = new Set((history.at(-1) ?? []).flat(2));
  const satOutLastRound = (id: string) => lastRoundIds.size > 0 && !lastRoundIds.has(id);
  const mustPlay = active
    .filter((player) => player.mustPlay || (settings.satOutMustPlay && satOutLastRound(player.id)))
    .map((player) => player.id);

  const draw = generateRound({
    players: active.map(({ id, rating, gender }) => ({ id, rating, gender })),
    level: settings.level,
    genderMode: settings.genderRule ? settings.genderMode : 'any',
    history,
    mustPlay,
    fixedTeams: settings.fixedTeamsOn ? settings.fixedTeams : [],
    opponents: settings.opponentsOn ? settings.opponents : [],
    pinned: keptMatches,
    maxCourts,
  });
  return { draw, pinned: keptMatches };
};
