import { STATUS_BAR_COLORS, ThemeProvider } from '@/components/ui/theme-provider';
import { visibleColor } from '@/features/groups/groupColor';
import { AppearanceTab } from '@/features/profile/tabs/AppearanceTab';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const root = document.documentElement;
let deviceIsDark = false;
let deviceChanged = () => {};

const setDeviceDark = (dark: boolean) => {
  deviceIsDark = dark;
  act(() => deviceChanged());
};

const statusBarColor = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

const renderTab = () =>
  render(
    <ThemeProvider>
      <AppearanceTab />
    </ThemeProvider>
  );

beforeEach(() => {
  localStorage.removeItem('theme');
  document.head.innerHTML = '<meta name="theme-color" content="#ffffff" />';
  deviceIsDark = false;
  deviceChanged = () => {};
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return deviceIsDark;
    },
    addEventListener: (_: string, listener: () => void) => (deviceChanged = listener),
    removeEventListener: () => (deviceChanged = () => {}),
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  root.classList.remove('light', 'dark');
});

describe('light and dark mode', () => {
  it('follows the device until something is chosen', () => {
    renderTab();
    expect(screen.getByRole('radio', { name: 'Automatisch' })).toBeChecked();
    expect(root).not.toHaveClass('dark');

    setDeviceDark(true);
    expect(root).toHaveClass('dark');
    expect(statusBarColor()).toBe(STATUS_BAR_COLORS.dark);
  });

  it('keeps the choice when the device changes, and saves it', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('radio', { name: 'Dunkel' }));
    expect(root).toHaveClass('dark');
    expect(localStorage.getItem('theme')).toBe('dark');

    await userEvent.click(screen.getByRole('radio', { name: 'Hell' }));
    setDeviceDark(true);
    expect(root).not.toHaveClass('dark');
    expect(statusBarColor()).toBe(STATUS_BAR_COLORS.light);
  });

  it('does not change when "d" is pressed', async () => {
    renderTab();
    await userEvent.keyboard('d');
    expect(root).not.toHaveClass('dark');
  });
});

describe('start-up script in index.html', () => {
  const html = readFileSync('index.html', 'utf8');
  const script = /<script>([\s\S]*?localStorage\.getItem\('theme'\)[\s\S]*?)<\/script>/.exec(html)![1];

  it.each([
    { choice: null, device: true, dark: true },
    { choice: null, device: false, dark: false },
    { choice: 'system', device: true, dark: true },
    { choice: 'light', device: true, dark: false },
    { choice: 'dark', device: false, dark: true },
  ])('choice $choice on a device with dark=$device starts with dark=$dark', ({ choice, device, dark }) => {
    if (choice) localStorage.setItem('theme', choice);
    deviceIsDark = device;
    new Function(script)();
    expect(root.classList.contains('dark')).toBe(dark);
    expect(statusBarColor()).toBe(dark ? STATUS_BAR_COLORS.dark : STATUS_BAR_COLORS.light);
  });
});

describe('visibleColor', () => {
  it('leaves out missing colours so callers can fall back', () => {
    expect(visibleColor(null)).toBeUndefined();
    expect(visibleColor('')).toBeUndefined();
    expect(visibleColor('#123456')).toContain('from #123456');
  });
});
