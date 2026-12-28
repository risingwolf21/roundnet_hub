// Unit tests for the playerzone profile parser, run against a saved HTML fixture.
// Pure (no network), so they run without the local stack:
//   deno test --allow-read --config supabase/functions/tests/deno.json supabase/functions/tests/fetchPlayerInfo.test.ts
import { assertEquals } from '@std/assert';
import { failReasonForStatus, parseLastRgIndex, parseProfile, playerIdFromRgId } from '../fetch-player-info/parse.ts';

const here = new URL('.', import.meta.url);
const profileHtml = Deno.readTextFileSync(new URL('fixtures/player-info/profile.html', here));

Deno.test('parseProfile: reads RG-Index, avatar and Pro status from the profile block only', () => {
  assertEquals(parseProfile(profileHtml), {
    rgIndex: 1532,
    avatarUrl: 'https://pstaassets.blob.core.windows.net/assets/players/profile_MAX1234-2024-03-01-10-00-00.jpg',
    pro: false,
  });
});

Deno.test('parseProfile: a bare `pro` attribute on the badge marks an RGX Pro player', () => {
  const pro = profileHtml.replace('<rg-score-badge score="1532"', '<rg-score-badge score="1532" pro');
  assertEquals(parseProfile(pro)?.pro, true);
});

Deno.test('parseProfile: a page without the profile block (layout changed) returns null, not zeros', () => {
  const oldLayout =
    '<div class="player-card"><img class="player-img" src="x.jpg"><span class="rgx-value">1500</span></div>';
  assertEquals(parseProfile(oldLayout), null);
});

Deno.test('parseProfile: an unrated player has no RG-Index instead of 0', () => {
  const unrated = profileHtml.replace(/<rg-score-badge score="1532"[^>]*>/, '<rg-score-badge score="">');
  assertEquals(parseProfile(unrated)?.rgIndex, null);
});

// Rows as Playerzone's rating history shows them, newest first: points before the entry, then the change.
const historyRow = (title: string, points: string, diff: string) => `
  <tr class="elo-history-row" onclick="toggleEloGames(this)">
    <td><i class="material-icons elo-history-expand">expand_more</i></td>
    <td>06. Jun 2026</td><td>${title}</td>
    <td class="elo-history-points">${points}</td><td>0</td>
    <td class="elo-history-diff-${diff.startsWith('-') ? 'negative' : 'positive'}">
        ${diff}
    </td>
  </tr>`;
const history = (...rows: string[]) =>
  `<div class="elo-history"><table class="elo-history-table"><tbody>${rows.join('')}</tbody></table></div>`;

Deno.test('parseLastRgIndex: the index before the 18-month reset', () => {
  assertEquals(
    parseLastRgIndex(
      history(
        historyRow('18 Months inactive (points reset)', '1162', '-1162'),
        historyRow('15 Months inactive', '1180', '-18')
      )
    ),
    1162
  );
});

Deno.test('parseLastRgIndex: without a reset the points after the newest entry', () => {
  assertEquals(
    parseLastRgIndex(history(historyRow('Masters', '1262', '-46'), historyRow('Open', '1222', '+\n   40'))),
    1216
  );
  assertEquals(parseLastRgIndex(history(historyRow('Open', '1222', '+\n   40'))), 1262);
});

Deno.test('parseLastRgIndex: a player who never had an index has none', () => {
  assertEquals(parseLastRgIndex(history()), null);
});

Deno.test('playerIdFromRgId: three letters + number, nothing else', () => {
  assertEquals(playerIdFromRgId('SAR221'), '221');
  assertEquals(playerIdFromRgId(' sar221 '), '221');
  assertEquals(playerIdFromRgId('MAX7072'), '7072');
  assertEquals(playerIdFromRgId('221'), null);
  assertEquals(playerIdFromRgId('SA221'), null);
  assertEquals(playerIdFromRgId('https://playerzone.roundnetgermany.de/players/221-sarah-kiel'), null);
  assertEquals(playerIdFromRgId('SAR221/../../admin'), null);
});

Deno.test('failReasonForStatus: only a 404 means the RG ID does not exist (not reported to Sentry)', () => {
  assertEquals(failReasonForStatus(404), 'not_found');
  assertEquals(failReasonForStatus(429), 'fetch_failed');
  assertEquals(failReasonForStatus(503), 'fetch_failed');
});
