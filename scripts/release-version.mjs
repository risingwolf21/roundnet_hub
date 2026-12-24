#!/usr/bin/env node
// Works out the release version of a commit on `production`: every merge into production adds one
// to the patch of the version in package.json, counted from the commit that last changed it.
// Nothing is committed back to the protected production branch; the same commit keeps its number.
// Usage: node scripts/release-version.mjs [commit] (default: HEAD). Needs the full git history.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

export function releaseVersion(commit) {
  const versionCommit = git('log', '-1', '--format=%H', '-G"version"', commit, '--', 'package.json');
  const releases = git('rev-list', '--count', '--first-parent', `${versionCommit}..${commit}`);
  const { version } = JSON.parse(git('show', `${commit}:package.json`));
  const [major, minor, patch] = version.split('.');
  return `${major}.${minor}.${Number(patch) + Number(releases)}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(releaseVersion(process.argv[2] ?? 'HEAD'));
}
