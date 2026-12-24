import { format, isAfter } from 'date-fns';
import groupBy from 'lodash.groupby';
import { parseSetScores, SetScore, TeamSide } from '../setScores';

/** A match with what the list needs to know about it. */
export type ListedGame = {
  match: UserMatchesView;
  sets: SetScore[];
  /** The team the signed-in user played in; null for matches of others. */
  mySide: TeamSide | null;
  /** Only for own matches: the user should enter the scores. */
  missingScores: boolean;
};

export type GameView = 'all' | 'mine' | 'missing';

export const toListedGame = (match: UserMatchesView, userId: string): ListedGame => {
  const sets = parseSetScores(match.set_scores);
  const mySide = findSide(match, userId);
  return { match, sets, mySide, missingScores: mySide !== null && sets.length === 0 };
};

const findSide = (match: UserMatchesView, userId: string): TeamSide | null => {
  if ([match.team_a_p1, match.team_a_p2].includes(userId)) return 'a';
  if ([match.team_b_p1, match.team_b_p2].includes(userId)) return 'b';
  return null;
};

export const isInView = (game: ListedGame, view: GameView) => {
  switch (view) {
    case 'all':
      return true;
    case 'mine':
      return game.mySide !== null;
    case 'missing':
      return game.missingScores;
  }
};

/** The days with matches and the matches of each day, newest first. `day` is e.g. "2026-03-05". */
export const groupByDay = (games: ListedGame[]) => {
  const createdAt = (game: ListedGame) => game.match.created_at ?? '';
  const days = Object.entries(groupBy(games, (game) => format(createdAt(game), 'yyyy-MM-dd')));
  return days
    .map(([day, gamesOfDay]) => ({
      day,
      games: [...gamesOfDay].sort((first, second) => (isAfter(createdAt(second), createdAt(first)) ? 1 : -1)),
    }))
    .sort((first, second) => (isAfter(first.day, second.day) ? -1 : 1));
};
