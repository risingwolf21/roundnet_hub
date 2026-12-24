import { Team } from './types';

/**
 * Players who are placed into the same group of four: a fixed team together with the fixed opponents of its
 * players, or a pair of fixed opponents.
 */
export type PlayerBlock = { kind: 'fixedTeam' | 'opponents'; ids: string[] };

export type PlayerBlocks = {
  /** Fixed teams first, then pairs of opponents. */
  blocks: PlayerBlock[];
  /** The fixed teams and opponent pairs that apply; impossible ones are left out. */
  fixedTeams: Team[];
  opponents: Team[];
};

/** Builds the blocks from the wished teams and opponents of the players who can be drawn. */
export const buildPlayerBlocks = (drawable: string[], wishedTeams: Team[], wishedOpponents: Team[]): PlayerBlocks => {
  const drawableIds = new Set(drawable);
  const isPossible = ([a, b]: Team) => a !== b && drawableIds.has(a) && drawableIds.has(b);

  const fixedTeams = wishedTeams.filter(isPossible);
  const teamedIds = new Set(fixedTeams.flat());
  const teamBlocks = fixedTeams.map((team): PlayerBlock => ({ kind: 'fixedTeam', ids: [...team] }));
  const blockOf = new Map<string, PlayerBlock>();
  teamBlocks.forEach((block) => block.ids.forEach((id) => blockOf.set(id, block)));

  const opponents: Team[] = [];
  const opponentBlocks: PlayerBlock[] = [];
  const idsWithOpponent = new Set<string>();
  for (const pair of wishedOpponents.filter(isPossible)) {
    const [a, b] = pair;
    // One opponent each, and two teamed players can't be told to play against each other.
    if (idsWithOpponent.has(a) || idsWithOpponent.has(b)) continue;
    if (teamedIds.has(a) && teamedIds.has(b)) continue;
    opponents.push(pair);
    pair.forEach((id) => idsWithOpponent.add(id));

    const teamBlock = blockOf.get(a) ?? blockOf.get(b);
    if (teamBlock) teamBlock.ids.push(teamBlock.ids.includes(a) ? b : a);
    else opponentBlocks.push({ kind: 'opponents', ids: [a, b] });
  }

  return { blocks: [...teamBlocks, ...opponentBlocks], fixedTeams, opponents };
};
