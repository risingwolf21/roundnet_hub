import { splitLinks } from '@/features/announcements/linkify';
import { describe, expect, it } from 'vitest';

describe('splitLinks', () => {
  it('keeps plain text as one part', () => {
    expect(splitLinks('Treffpunkt 8:15 Uhr')).toEqual([{ text: 'Treffpunkt 8:15 Uhr' }]);
  });

  it('turns web addresses into links and leaves trailing punctuation as text', () => {
    expect(splitLinks('Spielplan: https://ligaplan.de/2bl, und www.roundnet.de.')).toEqual([
      { text: 'Spielplan: ' },
      { text: 'https://ligaplan.de/2bl', href: 'https://ligaplan.de/2bl' },
      { text: ',' },
      { text: ' und ' },
      { text: 'www.roundnet.de', href: 'https://www.roundnet.de' },
      { text: '.' },
    ]);
  });
});
