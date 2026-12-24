// Suggests a group colour that is easy to tell apart from the colours already in use.
//
// Colours are compared by hue, their angle on the colour wheel (0 to 360 degrees). The suggestion is the hue whose
// nearest used hue is as far away as possible, in a fixed, pleasant saturation and lightness.

const SATURATION = 0.68;
const LIGHTNESS = 0.55;

// Below this saturation a colour looks grey (e.g. the old '#000' default). Its hue means nothing, so it is ignored.
const GREY_BELOW_SATURATION = 0.15;

// The hues to choose from are this many degrees apart; closer ones look the same.
const HUE_STEP = 2;

export interface Hsl {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

/** Picks a hex colour whose hue is as far as possible from those of the existing colours. */
export function pickDistinctColor(existing: Iterable<string | null | undefined>): string {
  const usedHues = [...existing]
    .map((color) => (color ? hexToHsl(color) : null))
    .filter((hsl) => hsl !== null)
    .filter((hsl) => hsl.s >= GREY_BELOW_SATURATION)
    .map((hsl) => hsl.h);

  if (usedHues.length === 0) return hslToHex(Math.floor(Math.random() * 360), SATURATION, LIGHTNESS);

  const candidates = Array.from({ length: 360 / HUE_STEP }, (_, index) => {
    const hue = index * HUE_STEP;
    return { hue, gap: Math.min(...usedHues.map((used) => hueDistance(hue, used))) };
  });
  const largestGap = Math.max(...candidates.map((candidate) => candidate.gap));

  // Several hues can be equally good (up to rounding errors). A random one lets "Neue Farbe" offer something new.
  const best = candidates.filter((candidate) => candidate.gap >= largestGap - 0.001);
  return hslToHex(best[Math.floor(Math.random() * best.length)].hue, SATURATION, LIGHTNESS);
}

/** Smallest distance between two hues on the colour wheel. */
const hueDistance = (a: number, b: number): number => {
  const distance = Math.abs(a - b) % 360;
  return distance > 180 ? 360 - distance : distance;
};

/** Standard conversion, see https://en.wikipedia.org/wiki/HSL_and_HSV#From_RGB. Null if `hex` is not a colour. */
export function hexToHsl(hex: string): Hsl | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;

  // '#abc' is short for '#aabbcc'.
  const digits = match[1].length === 3 ? match[1].replace(/./g, '$&$&') : match[1];
  const red = parseInt(digits.slice(0, 2), 16) / 255;
  const green = parseInt(digits.slice(2, 4), 16) / 255;
  const blue = parseInt(digits.slice(4, 6), 16) / 255;

  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const chroma = max - min;
  const lightness = (max + min) / 2;
  if (chroma === 0) return { h: 0, s: 0, l: lightness };

  // The strongest channel decides the sixth of the wheel, the other two the place in it.
  let sector: number;
  if (max === red) sector = (green - blue) / chroma;
  else if (max === green) sector = (blue - red) / chroma + 2;
  else sector = (red - green) / chroma + 4;

  return {
    h: (sector * 60 + 360) % 360,
    s: chroma / (1 - Math.abs(2 * lightness - 1)),
    l: lightness,
  };
}

/** Standard conversion, see https://en.wikipedia.org/wiki/HSL_and_HSV#HSL_to_RGB_alternative. */
export function hslToHex(hue: number, saturation: number, lightness: number): string {
  const amplitude = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const position = (offset + hue / 30) % 12;
    const value = lightness - amplitude * Math.max(-1, Math.min(position - 3, 9 - position, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/**
 * CSS for a colour somebody picked (group, item) used as text, dot or border. Dark mode lifts dark colours to a
 * lightness that shows on dark cards; light mode shows them as picked (--picked-color-min-lightness in global.css).
 */
export const visibleColor = (color: string | null | undefined): string | undefined =>
  color ? `oklch(from ${color} max(l, var(--picked-color-min-lightness)) c h)` : undefined;
