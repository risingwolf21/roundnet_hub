import type { KeyboardEvent } from 'react';

/** Makes a row that is not a real button react to Enter and Space like one. */
export const pickOnKey = (pick: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  pick();
};
