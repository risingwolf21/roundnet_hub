import { describe, expect, it } from 'vitest';
import { parsePrice, splitValues } from '@/features/shop/shopForm';

describe('shop item form', () => {
  it.each([
    ['35', 3500],
    ['35,5', 3550],
    ['35.50', 3550],
    [' 0 ', 0],
    ['', null],
    ['abc', null],
    ['-1', null],
  ])('parsePrice(%j) is %j', (text, cents) => {
    expect(parsePrice(text)).toBe(cents);
  });

  it('splits variant values, trimmed and without blanks or duplicates', () => {
    expect(splitValues(' S, M,,L , M ')).toEqual(['S', 'M', 'L']);
    expect(splitValues('')).toEqual([]);
  });
});
