import type { ShopItem, ShopItemDraft } from '@/repository/ShopRepository';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { op, RecordedQuery, supabaseMock } from './helpers/supabaseMock';

const storage = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn() }));

vi.mock('@/lib/supabase', async () => {
  const { supabaseClientMock } = await import('./helpers/supabaseMock');
  return { supabase: { ...supabaseClientMock, storage: { from: () => storage } } };
});
vi.mock('@/features/announcements/imageResize', () => ({
  compressImage: async (file: File) => new File(['small'], `small-${file.name}`, { type: 'image/jpeg' }),
}));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: vi.fn() }));
vi.mock('@/lib/queryClient', () => ({ queryClient: { invalidateQueries: vi.fn() } }));
vi.mock('@tanstack/react-query', () => ({ useMutation: (options: unknown) => options, useQuery: vi.fn() }));

import { ShopItemFiles, useSaveShopItem } from '@/tanstack/shop';

const field = {
  label: 'Name',
  kind: 'text' as const,
  required: true,
  max_length: 15,
  min_value: null,
  max_value: null,
  options: [],
  price_cents: 0,
};
const variant = { value2: '', stock: 3, price_cents: null };

const draft: ShopItemDraft = {
  group: 'g1',
  name: 'Trikot',
  description: '',
  price_cents: 3500,
  axis1: 'Größe',
  axis2: null,
  round: null,
  variants: [
    { ...variant, value1: 'S' },
    { ...variant, value1: 'M', price_cents: 4200 },
  ],
  fields: [],
};

const item = {
  id: 'item1',
  size_chart_path: 'item1/chart.pdf',
  variants: [
    { ...variant, id: 'v-s', value1: 'S', item: 'item1', position: 0 },
    { ...variant, id: 'v-l', value1: 'L', item: 'item1', position: 1 },
  ],
  fields: [
    { ...field, id: 'f-name', item: 'item1', position: 0 },
    { ...field, id: 'f-old', item: 'item1', position: 1 },
  ],
  images: [
    { id: 'i0', path: 'item1/0.jpg', position: 0, url: '' },
    { id: 'i1', path: 'item1/1.jpg', position: 1, url: '' },
    { id: 'i4', path: 'item1/4.jpg', position: 4, url: '' },
  ],
} as unknown as ShopItem;

const noFiles: ShopItemFiles = { kept: [], added: [] };

type SaveItem = (input: { draft: ShopItemDraft; item?: ShopItem; files: ShopItemFiles }) => Promise<string>;
const save: SaveItem = (input) => {
  const { result } = renderHook(() => useSaveShopItem());
  return (result.current as unknown as { mutationFn: SaveItem }).mutationFn(input);
};

/** The writes to a table, e.g. ['delete', …] with the ids it was limited to. */
const writes = (table: string) =>
  supabaseMock.queries
    .filter((query) => query.table === table)
    .map((query) => ({ ...firstOp(query), ids: ids(query) }));
const firstOp = (query: RecordedQuery) => ({ action: query.ops[0][0], values: query.ops[0][1][0] });
const ids = (query: RecordedQuery) => (op(query, 'in') ?? op(query, 'eq'))?.[1];

beforeEach(() => {
  supabaseMock.reset();
  supabaseMock.respond = () => ({ data: { id: 'new-item' }, error: null });
  storage.upload.mockResolvedValue({ error: null });
  let fileNumber = 0;
  vi.spyOn(crypto, 'randomUUID').mockImplementation(() => `file${++fileNumber}` as ReturnType<Crypto['randomUUID']>);
});
afterEach(() => {
  vi.restoreAllMocks();
  storage.upload.mockReset();
  storage.remove.mockReset();
});

test('creates an item with its fields and variants', async () => {
  const id = await save({ draft: { ...draft, fields: [field] }, files: noFiles });

  expect(id).toBe('new-item');
  const { variants: _variants, fields: _fields, ...columns } = draft;
  expect(writes('shop_items')).toEqual([{ action: 'insert', values: columns }]);
  expect(writes('shop_item_fields')).toEqual([
    { action: 'insert', values: { ...field, position: 0, item: 'new-item' } },
  ]);
  expect(writes('shop_item_variants')).toEqual([
    {
      action: 'upsert',
      values: [
        { ...draft.variants[0], item: 'new-item', position: 0 },
        { ...draft.variants[1], item: 'new-item', position: 1 },
      ],
    },
  ]);
  expect(storage.upload).not.toHaveBeenCalled();
});

test('changing an item removes what is gone and keeps the ids of the rest', async () => {
  const fields = [field, { ...field, id: 'f-name', label: 'Nachname' }];

  expect(await save({ draft: { ...draft, fields }, item, files: { ...noFiles, kept: item.images } })).toBe('item1');

  const { name, description, price_cents, axis1, axis2 } = draft;
  expect(writes('shop_items')).toEqual([
    // The group and the group order of an item never change.
    { action: 'update', values: { name, description, price_cents, axis1, axis2 }, ids: 'item1' },
  ]);
  expect(writes('shop_item_fields')).toEqual([
    { action: 'delete', ids: ['f-old'] },
    { action: 'insert', values: { ...field, position: 0, item: 'item1' } },
    { action: 'update', values: { ...field, label: 'Nachname', position: 1 }, ids: 'f-name' },
  ]);
  expect(writes('shop_item_variants')).toMatchObject([{ action: 'delete', ids: ['v-l'] }, { action: 'upsert' }]);
  expect(writes('shop_item_images')).toEqual([]);
  expect(storage.remove).not.toHaveBeenCalled();
});

test('removes dropped photos and adds new ones after the last one that stays', async () => {
  const added = [new File(['a'], 'a.png', { type: 'image/png' }), new File(['b'], 'b.png', { type: 'image/png' })];

  await save({ draft, item, files: { kept: [item.images[1]], added } });

  expect(storage.remove).toHaveBeenCalledWith(['item1/0.jpg', 'item1/4.jpg']);
  expect(storage.upload.mock.calls.map(([path, file]) => [path, file.name])).toEqual([
    ['item1/file1.jpg', 'small-a.png'],
    ['item1/file2.jpg', 'small-b.png'],
  ]);
  expect(writes('shop_item_images')).toEqual([
    { action: 'delete', ids: ['i0', 'i4'] },
    {
      action: 'insert',
      values: [
        { path: 'item1/file1.jpg', position: 2, item: 'item1' },
        { path: 'item1/file2.jpg', position: 3, item: 'item1' },
      ],
    },
  ]);
});

test('replaces the size chart; a PDF is uploaded as it is', async () => {
  const sizeChart = new File(['pdf'], 'chart.pdf', { type: 'application/pdf' });

  await save({ draft, item, files: { ...noFiles, kept: item.images, sizeChart } });

  expect(storage.upload.mock.calls.map(([path, file]) => [path, file.name])).toEqual([
    ['item1/file1.pdf', 'chart.pdf'],
  ]);
  expect(writes('shop_items')[1]).toEqual({
    action: 'update',
    values: { size_chart_path: 'item1/file1.pdf' },
    ids: 'item1',
  });
  expect(storage.remove).toHaveBeenCalledWith(['item1/chart.pdf']);
});

test('removes the size chart', async () => {
  await save({ draft, item, files: { ...noFiles, kept: item.images, sizeChart: null } });

  expect(writes('shop_items')[1]).toEqual({ action: 'update', values: { size_chart_path: null }, ids: 'item1' });
  expect(storage.remove).toHaveBeenCalledWith(['item1/chart.pdf']);
});
