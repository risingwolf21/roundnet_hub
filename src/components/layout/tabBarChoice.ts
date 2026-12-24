/** Pages a person can put into the three middle slots of the phone tab bar, in picker order. */
export const TAB_KEYS = [
  'events',
  'notifications',
  'account',
  'announcements',
  'drinks',
  'drinksHistory',
  'drinksPayments',
  'costs',
  'groups',
  'matches',
  'leaderboard',
  'constellations',
  'coaching',
  'shop',
  'challenges',
  'bundesliga',
  'items',
] as const;

export type TabKey = (typeof TAB_KEYS)[number];
/** One middle slot; empty only when the user can open none of the defaults left for it. */
export type TabSlot = TabKey | null;

export const DEFAULT_TABS: TabKey[] = ['events', 'notifications', 'account'];

const isTabKey = (key: string): key is TabKey => (TAB_KEYS as readonly string[]).includes(key);

/**
 * Turns the saved choice (null = never changed) into the three slots to show. A saved page the user can't open
 * (or an unknown or repeated one) is replaced by the next default that isn't on the bar yet.
 */
export function resolveTabs(saved: readonly string[] | null | undefined, canOpen: (key: TabKey) => boolean): TabSlot[] {
  const wanted = (saved ?? DEFAULT_TABS).slice(0, DEFAULT_TABS.length);
  const kept = wanted.map((key, index) =>
    isTabKey(key) && canOpen(key) && wanted.indexOf(key) === index ? key : null
  );
  while (kept.length < DEFAULT_TABS.length) kept.push(null);

  const spare = DEFAULT_TABS.filter((key) => canOpen(key) && !kept.includes(key));
  return kept.map((key) => key ?? spare.shift() ?? null);
}

/** Puts a page into a slot. If it already sits in another slot, the two slots swap. */
export function pickTab(current: TabSlot[], slot: number, key: TabKey): TabSlot[] {
  const next = [...current];
  const from = next.indexOf(key);
  if (from !== -1) next[from] = next[slot];
  next[slot] = key;
  return next;
}

const isOn = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/**
 * The tab whose page you are on: the longest tab path the URL starts with, else a tab in the same area
 * (/training/123 → Termine, /drinks/payments → Getränke when only that is on the bar).
 */
export function activeTabPath(pathname: string, tabPaths: string[]): string | undefined {
  const exact = tabPaths.filter((path) => isOn(pathname, `/${path}`)).sort((a, b) => b.length - a.length)[0];
  return exact ?? tabPaths.find((path) => isOn(pathname, `/${path.split('/')[0]}`));
}
