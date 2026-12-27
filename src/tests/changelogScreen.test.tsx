import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import React from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { query } = vi.hoisted(() => ({ query: { current: {} as Record<string, unknown> } }));

vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: null }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => <header /> }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/admin', () => ({ useChangelog: () => query.current }));

import ChangelogScreen from '@/features/admin/ChangelogScreen';
import { parseChangelog } from '@/repository/ChangelogRepository';

const markdown = `# Changelog

Newest first.

## 2.1.51 (2026-12-24 22:07)

- **Dark mode** ([#276](https://github.com/o/r/pull/276)): follows the phone.

## 2.1.50 (2026-12-24 14:18)

- **Changelog (every release)** ([#271](https://github.com/o/r/pull/271))
`;

describe('parseChangelog', () => {
  test('reads versions, dates and changes, with or without a description', () => {
    expect(parseChangelog(markdown)).toEqual([
      {
        version: '2.1.51',
        releasedAt: '2026-12-24T22:07',
        changes: [
          {
            title: 'Dark mode',
            description: 'follows the phone.',
            prNumber: '276',
            prUrl: 'https://github.com/o/r/pull/276',
          },
        ],
      },
      {
        version: '2.1.50',
        releasedAt: '2026-12-24T14:18',
        changes: [
          {
            title: 'Changelog (every release)',
            description: undefined,
            prNumber: '271',
            prUrl: 'https://github.com/o/r/pull/271',
          },
        ],
      },
    ]);
  });

  test('misses no line of the real CHANGELOG.md', () => {
    const file = readFileSync('CHANGELOG.md', 'utf8');
    const releases = parseChangelog(file);
    expect(releases).toHaveLength(file.match(/^## /gm)!.length);
    expect(releases.flatMap((release) => release.changes)).toHaveLength(file.match(/^- /gm)!.length);
  });
});

describe('ChangelogScreen', () => {
  beforeEach(() => {
    query.current = { data: parseChangelog(markdown), isLoading: false, isError: false, refetch: vi.fn() };
  });

  test('shows the newest version open and opens older ones on tap', () => {
    render(<ChangelogScreen />);
    expect(screen.getByRole('link', { name: /Dark mode/ })).toHaveAttribute('href', 'https://github.com/o/r/pull/276');
    expect(screen.queryByText('Changelog (every release)')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /2\.1\.50/ }));
    expect(screen.getByText('Changelog (every release)')).toBeInTheDocument();
  });

  test('offers a retry when loading fails', () => {
    const refetch = vi.fn();
    query.current = { data: undefined, isLoading: false, isError: true, refetch };
    render(<ChangelogScreen />);
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(refetch).toHaveBeenCalled();
  });
});
