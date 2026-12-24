import { activeTabPath, DEFAULT_TABS, pickTab, resolveTabs, TabKey } from '@/components/layout/tabBarChoice';
import { describe, expect, it } from 'vitest';

const all = () => true;
const only =
  (...keys: TabKey[]) =>
  (key: TabKey) =>
    keys.includes(key);

describe('resolveTabs', () => {
  it('uses the defaults when nothing is saved', () => {
    expect(resolveTabs(null, all)).toEqual(DEFAULT_TABS);
    expect(resolveTabs(undefined, all)).toEqual(['events', 'notifications', 'account']);
  });

  it('keeps a saved choice in its order', () => {
    expect(resolveTabs(['shop', 'account', 'matches'], all)).toEqual(['shop', 'account', 'matches']);
  });

  it('replaces a page the user can no longer open with the next unused default', () => {
    const can = only('events', 'notifications', 'account', 'matches');
    expect(resolveTabs(['shop', 'notifications', 'matches'], can)).toEqual(['events', 'notifications', 'matches']);
    expect(resolveTabs(['events', 'shop', 'notifications'], can)).toEqual(['events', 'account', 'notifications']);
  });

  it('drops unknown keys and duplicates like a missing page', () => {
    expect(resolveTabs(['nope', 'shop', 'shop'], all)).toEqual(['events', 'shop', 'notifications']);
  });

  it('leaves a slot empty when no default is left, like the hidden Termine tab today', () => {
    expect(resolveTabs(null, only('notifications', 'account'))).toEqual([null, 'notifications', 'account']);
  });

  it('pads a short saved list to three slots', () => {
    expect(resolveTabs(['shop'], all)).toEqual(['shop', 'events', 'notifications']);
  });
});

describe('pickTab', () => {
  it('puts a page into a slot', () => {
    expect(pickTab(['events', 'notifications', 'account'], 1, 'shop')).toEqual(['events', 'shop', 'account']);
  });

  it('swaps two slots when the page is already on the bar', () => {
    expect(pickTab(['events', 'notifications', 'account'], 0, 'account')).toEqual([
      'account',
      'notifications',
      'events',
    ]);
  });

  it('fills an empty slot', () => {
    expect(pickTab([null, 'notifications', 'account'], 0, 'groups')).toEqual(['groups', 'notifications', 'account']);
  });
});

describe('activeTabPath', () => {
  const bar = ['training/list', 'matches/list', 'matches/leaderboard'];

  it('marks the tab of the page you are on', () => {
    expect(activeTabPath('/matches/leaderboard', bar)).toBe('matches/leaderboard');
    expect(activeTabPath('/matches/list', bar)).toBe('matches/list');
  });

  it('marks the tab of the same area on detail pages', () => {
    expect(activeTabPath('/training/123', bar)).toBe('training/list');
    expect(activeTabPath('/drinks/payments', ['drinks/list'])).toBe('drinks/list');
  });

  it('marks nothing on pages without a tab', () => {
    expect(activeTabPath('/shop', bar)).toBeUndefined();
    expect(activeTabPath('/home', bar)).toBeUndefined();
  });
});
