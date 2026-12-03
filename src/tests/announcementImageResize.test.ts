import { fitWithin } from '@/features/announcements/imageResize';
import { describe, expect, it } from 'vitest';

describe('fitWithin', () => {
  it('shrinks the longer side to 1600 px and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });

  it('never upscales small images', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('rounds to whole pixels', () => {
    expect(fitWithin(4032, 3023)).toEqual({ width: 1600, height: 1200 });
  });
});
