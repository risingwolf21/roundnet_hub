#!/usr/bin/env node
// Writes CHANGELOG.md: one section per release (= merge into `production`) with its merged PRs.
//
// The file is rebuilt from the git history and the GitHub PRs every time, so a run that failed is
// made up for by the next one. A PR is described by its title, plus the text of its line
// `- #123: what changed` in the release PR, if there is one.
//
// Usage: node scripts/changelog.mjs (needs the full git history and a signed-in `gh`).
// CI runs it after every release (production.yml).
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { git, releaseVersion } from './release-version.mjs';

const REPO = 'risingwolf21/roundnet_hub';
const PRODUCTION = 'origin/production';
// Releases have version numbers since this commit (#106); older ones are left out.
const FIRST_RELEASE = '6d3907ad';
const PRS_PER_PAGE = 100;

const HEADER = `# Changelog

Every release with the pull requests it brought, newest first. Times are German time.

<!-- Written by scripts/changelog.mjs after every release. Do not edit by hand: change the title of
     the pull request, or its line in the release pull request, and the next run picks it up. -->
`;

function main() {
  const pullRequests = fetchMergedPullRequests();
  const releases = git('rev-list', '--first-parent', `${FIRST_RELEASE}^..${PRODUCTION}`).split('\n');
  const sections = releases.map((commit) => releaseSection(commit, pullRequests));
  writeFileSync('CHANGELOG.md', [HEADER, ...sections].join('\n'));
}

function fetchMergedPullRequests() {
  const pullRequests = [];
  for (let page = 1; ; page++) {
    const url = `repos/${REPO}/pulls?state=closed&per_page=${PRS_PER_PAGE}&page=${page}`;
    const response = execFileSync('gh', ['api', url], { encoding: 'utf8', maxBuffer: Infinity });
    const batch = JSON.parse(response);
    pullRequests.push(...batch.filter((pr) => pr.merged_at));
    if (batch.length < PRS_PER_PAGE) return pullRequests;
  }
}

function releaseSection(commit, pullRequests) {
  const commits = new Set(git('rev-list', `${commit}^1..${commit}`).split('\n'));
  const merged = pullRequests.filter((pr) => commits.has(pr.merge_commit_sha));
  const releasePr = merged.find((pr) => pr.merge_commit_sha === commit);
  const date = formatDate(git('log', '-1', '--format=%cI', commit));

  return formatRelease({
    version: releaseVersion(commit),
    date,
    changes: merged.filter((pr) => !isBranchSync(pr)),
    descriptions: readDescriptions(releasePr?.body),
  });
}

/** Release PRs and merges of production back into master only move changes that have their own PR. */
export function isBranchSync(pr) {
  const isRelease = pr.base.ref === 'production' && pr.head.ref === 'master';
  return isRelease || pr.head.ref === 'production' || /^Merge production into master/i.test(pr.title);
}

/** Reads the lines `- #123: what changed` of a release PR into a map of PR number → text. */
export function readDescriptions(body) {
  const lines = (body ?? '').matchAll(/^[-*] #(\d+): (.+)$/gm);
  return new Map([...lines].map(([, number, text]) => [Number(number), text.trim()]));
}

export function formatRelease({ version, date, changes, descriptions }) {
  const lines = [...changes]
    .sort((a, b) => a.merged_at.localeCompare(b.merged_at))
    .map((pr) => {
      const link = `[#${pr.number}](https://github.com/${REPO}/pull/${pr.number})`;
      const description = descriptions.get(pr.number);
      return description ? `- **${pr.title}** (${link}): ${description}` : `- **${pr.title}** (${link})`;
    });
  return `## ${version} (${date})\n\n${lines.join('\n')}\n`;
}

/** 2026-12-24T09:22:45Z → 2026-12-24 10:22 */
export function formatDate(isoDate) {
  // Swedish writes dates as YYYY-MM-DD HH:mm.
  const format = { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin' };
  return new Date(isoDate).toLocaleString('sv-SE', format);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
