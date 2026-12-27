export type Change = { title: string; description?: string; prNumber: string; prUrl: string };
export type Release = {
  version: string;
  /** German time, e.g. "2026-12-24T22:07" */
  releasedAt: string;
  changes: Change[];
};

// Read from GitHub, not bundled: CI adds a release to the file after that release is built, so a bundled copy would
// always miss the version it is part of.
const CHANGELOG_URL = 'https://raw.githubusercontent.com/risingwolf21/roundnet_hub/master/CHANGELOG.md';

export const fetchChangelog = async (): Promise<Release[]> => {
  const response = await fetch(CHANGELOG_URL);
  if (!response.ok) throw new Error(`Changelog: HTTP ${response.status}`);
  return parseChangelog(await response.text());
};

// "## 2.1.51 (2026-12-24 22:07)"
const RELEASE_HEADING = /^(\S+) \((\S+) (\S+)\)/;
// "- **Title** ([#271](https://…/pull/271)): description", the description is optional
const CHANGE_LINE = /^- \*\*(.+)\*\* \(\[#(\d+)\]\((https:[^)]+)\)\)(?:: (.+))?$/gm;

/** Reads the sections that scripts/changelog.mjs writes, newest release first. */
export const parseChangelog = (markdown: string): Release[] => {
  const [, ...sections] = markdown.split(/^## /m);
  return sections.map((section) => {
    const [, version, date, time] = section.match(RELEASE_HEADING)!;
    const changes = [...section.matchAll(CHANGE_LINE)].map(([, title, prNumber, prUrl, description]) => ({
      title,
      description,
      prNumber,
      prUrl,
    }));
    return { version, releasedAt: `${date}T${time}`, changes };
  });
};
