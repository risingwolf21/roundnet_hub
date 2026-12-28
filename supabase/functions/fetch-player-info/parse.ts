// Pure parsers for a playerzone player profile — no IO, no Deno globals, so they can be unit-tested.
import { load } from 'cheerio';

export const PLAYERZONE = 'https://playerzone.roundnetgermany.de';

export interface ScrapedProfile {
  rgIndex: number | null;
  avatarUrl: string | null;
  pro: boolean; // the badge carries a bare `pro` attribute for RGX Pro players
}

/**
 * RG ID ("SAR221") → playerzone player id ("221"). The letters are the first name's; playerzone needs only the number.
 * Anything else → null, so the function never fetches a URL built from made-up input.
 */
export const playerIdFromRgId = (rgId: string): string | null => /^[A-Za-z]{3}(\d+)$/.exec(rgId.trim())?.[1] ?? null;

/** Why a profile request failed: 404 = no player has this number (a mistyped RG ID), anything else = Playerzone trouble. */
export const failReasonForStatus = (status: number): 'not_found' | 'fetch_failed' =>
  status === 404 ? 'not_found' : 'fetch_failed';

/**
 * The last RG index before RG reset it (18 months without a tournament), from the `html` of Playerzone's
 * rating history. Rows are newest first with the points before the entry and its change; the reset is a row
 * like "1162, -1162". Null for a player who never had an index.
 */
export const parseLastRgIndex = (html: string): number | null => {
  const row = load(html)('.elo-history-row').first();
  const toNumber = (text: string) => Number(text.replace(/\s/g, ''));
  const before = toNumber(row.find('.elo-history-points').text());
  const after = before + toNumber(row.find('.elo-history-diff-negative, .elo-history-diff-positive').text());
  return (after > 0 ? after : before) || null;
};

/**
 * Reads RG-Index, avatar and Pro status from a profile page. Returns null when the profile block is missing,
 * i.e. playerzone changed its layout; the caller must then keep the stored values instead of writing blanks.
 */
export const parseProfile = (html: string): ScrapedProfile | null => {
  const $ = load(html);
  // Scope everything to the profile block: the page also shows other players' badges and photos.
  const profile = $('.rg-player-profile').first();
  if (profile.length === 0) return null;

  const badge = profile.find('.rg-player-profile--rgx rg-score-badge').first();
  const score = badge.attr('score')?.trim();
  return {
    // No badge (unrated player) or no digits → unknown, never 0.
    rgIndex: score && /^\d+$/.test(score) ? Number(score) : null,
    avatarUrl: profile.find('img.rg-player-profile--image').first().attr('src')?.trim() || null,
    pro: badge.attr('pro') !== undefined,
  };
};
