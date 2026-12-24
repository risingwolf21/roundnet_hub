import { describe, expect, it } from 'vitest';
// @ts-expect-error A plain script that CI runs with Node, without types.
import { formatDate, formatRelease, isBranchSync, readDescriptions } from '../../scripts/changelog.mjs';

const pullRequest = (number: number, title: string, base = 'master', head = 'some-branch') => ({
  number,
  title,
  merged_at: `2026-12-24T10:0${number}:00Z`,
  base: { ref: base },
  head: { ref: head },
});

describe('changelog', () => {
  it('lists the PRs in merge order, with the text from the release PR where there is one', () => {
    const descriptions = readDescriptions(
      'New:\r\n- #1: Face ID and fingerprint.\r\nAlso everything from (#2): not a list line.\r\n'
    );
    const release = formatRelease({
      version: '2.1.49',
      date: '2026-12-24 12:00',
      changes: [pullRequest(2, 'Fix logout'), pullRequest(1, 'Log in with a passkey')],
      descriptions,
    });

    expect(release).toBe(`## 2.1.49 (2026-12-24 12:00)

- **Log in with a passkey** ([#1](https://github.com/risingwolf21/roundnet_hub/pull/1)): Face ID and fingerprint.
- **Fix logout** ([#2](https://github.com/risingwolf21/roundnet_hub/pull/2))
`);
  });

  it('reads no descriptions from a release PR without text', () => {
    expect(readDescriptions(null).size).toBe(0);
  });

  it('leaves out release PRs and merges of production into master, but keeps hotfixes', () => {
    expect(isBranchSync(pullRequest(1, 'Release 2.1.49', 'production', 'master'))).toBe(true);
    expect(isBranchSync(pullRequest(2, 'Merge pull request #220', 'master', 'production'))).toBe(true);
    expect(isBranchSync(pullRequest(3, 'Merge production into master (fix from #238)'))).toBe(true);
    expect(isBranchSync(pullRequest(4, 'fix: offline errors', 'production', 'fix/sentry'))).toBe(false);
  });

  it('shows German time in summer and winter', () => {
    expect(formatDate('2026-12-24T09:22:45Z')).toBe('2026-12-24 10:22');
    expect(formatDate('2026-07-01T22:30:00Z')).toBe('2026-07-02 00:30');
  });
});
