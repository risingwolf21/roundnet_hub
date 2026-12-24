import '@testing-library/jest-dom/vitest';
import { i18nReady } from '@/translation/i18n';
import { cleanup } from '@testing-library/react';
import { v4 as uuid } from 'uuid';
import { afterEach, vi } from 'vitest';

// jsdom has no IndexedDB, where queryClient.tsx keeps its cache: tests start with an empty cache and save nothing.
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

// Components render real (German) texts in tests.
await i18nReady;

export const GROUP_A_ID = uuid();
export const PUBLIC_MAIN_GROUP_ID = uuid();

export const SETUP = {
  main_group: {
    id: PUBLIC_MAIN_GROUP_ID,
    name: 'Public Main Group',
  },
  group_a: {
    id: GROUP_A_ID,
    name: 'Test Group',
  },
};

// runs a clean after each test case (e.g. clearing jsdom)
afterEach(() => {
  cleanup();
});
