import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SwipeSheet } from '@/components/SwipeSheet';

describe('SwipeSheet with the on-screen keyboard open', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('sits above the keyboard and fits into the visible area (iOS keeps it behind the keyboard otherwise)', () => {
    vi.stubGlobal('innerHeight', 800);
    vi.stubGlobal('visualViewport', {
      height: 450,
      offsetTop: 0,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    render(
      <SwipeSheet open onClose={() => {}} title="Gegenstand bearbeiten">
        <input aria-label="Name" />
      </SwipeSheet>
    );
    const sheet = screen.getByRole('dialog');
    expect(sheet.style.bottom).toBe('350px');
    expect(sheet.style.maxHeight).toBe('434px');
  });

  test('stays at the bottom without a keyboard', () => {
    vi.stubGlobal('innerHeight', 800);
    vi.stubGlobal('visualViewport', {
      height: 800,
      offsetTop: 0,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    render(
      <SwipeSheet open onClose={() => {}} title="Gegenstand bearbeiten">
        <input aria-label="Name" />
      </SwipeSheet>
    );
    expect(screen.getByRole('dialog').style.bottom).toBe('');
  });
});
