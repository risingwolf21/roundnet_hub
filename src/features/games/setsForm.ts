import { formatDateToDatabase } from '@/utils';
import { v4 as uuid } from 'uuid';

// What the two score forms (new match, change the scores of a match) have in common.

/** `matchId` is empty for a match that isn't saved yet. */
export const createSet = (matchId: string, setNumber: number, type: 'normal' | 'spezi' = 'normal'): MatchSet => ({
  id: uuid(),
  created_at: formatDateToDatabase(new Date()),
  set_number: setNumber,
  match: matchId,
  team_a_score: 0,
  team_b_score: 0,
  type,
  set_awarded: null,
});

/** Numbers the sets from 1, e.g. after one was removed. */
export const renumber = (sets: MatchSet[]) => sets.map((set, index) => ({ ...set, set_number: index + 1 }));
