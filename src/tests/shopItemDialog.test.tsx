import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { save, archive, confirm } = vi.hoisted(() => ({ save: vi.fn(), archive: vi.fn(), confirm: vi.fn() }));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm }) }));
vi.mock('@/tanstack/shop', () => ({
  useSaveShopItem: () => ({ mutateAsync: save, isPending: false }),
  useArchiveShopItem: () => ({ mutateAsync: archive, isPending: false }),
}));
vi.mock('@/repository/ShopRepository', () => ({ shopFileUrl: (path: string) => `https://files.test/${path}` }));

import { ShopItemDialog } from '@/features/shop/dialogs/ShopItemDialog';
import type { ShopItem, ShopRound } from '@/repository/ShopRepository';

const shirt: ShopItem = {
  id: 'shirt',
  group: 'club',
  name: 'Trikot',
  description: 'Rot',
  price_cents: 3500,
  axis1: 'Schnitt',
  axis2: null,
  size_chart_path: 'shirt/chart.pdf',
  archived_at: null,
  created_at: '2026-12-01T00:00:00Z',
  round: null,
  variants: [
    { id: 'v1', item: 'shirt', value1: 'Kurz', value2: '', position: 0, stock: 4, price_cents: null },
    { id: 'v2', item: 'shirt', value1: 'Lang', value2: '', position: 1, stock: 2, price_cents: 4200 },
  ],
  fields: [
    {
      id: 'initials',
      item: 'shirt',
      label: 'Initialen',
      kind: 'code',
      required: false,
      max_length: 2,
      min_value: null,
      max_value: null,
      options: [],
      position: 0,
      price_cents: 300,
    },
  ],
  images: [
    { id: 'front', path: 'shirt/front.jpg', position: 0, url: 'https://files.test/front.jpg' },
    { id: 'back', path: 'shirt/back.jpg', position: 1, url: 'https://files.test/back.jpg' },
  ],
};

const onClose = vi.fn();
const openDialog = (payload: { item?: ShopItem; round?: ShopRound } = {}) =>
  render(
    <ShopItemDialog
      open
      onClose={onClose}
      payload={{ groups: [{ group: 'club', name: 'Verein', color: '#123456', can_manage: true }], ...payload }}
    />
  );

/** Replaces the text of a field; quicker than typing. */
const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const toggle = (name: RegExp) => userEvent.click(screen.getByRole('switch', { name }));
const savedDraft = () => save.mock.calls[0][0].draft;

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue('saved-id');
  confirm.mockResolvedValue(true);
});

describe('ShopItemDialog: a new item', () => {
  test('shows what is missing and saves nothing', async () => {
    openDialog();
    await click('Artikel anlegen');

    expect(screen.getByText('Gib einen Namen ein.')).toBeInTheDocument();
    expect(screen.getByText('Gib einen Preis ein, z. B. 35,00.')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  test('without variants it has one stock number', async () => {
    openDialog();
    fill('Name', ' Ball ');
    fill('Preis', '12,5');
    await click('Stück auf Lager +');
    await click('Artikel anlegen');

    expect(savedDraft()).toEqual({
      group: 'club',
      name: 'Ball',
      description: '',
      price_cents: 1250,
      axis1: null,
      axis2: null,
      round: null,
      variants: [{ value1: '', value2: '', stock: 1, price_cents: null }],
      fields: [],
    });
    expect(onClose).toHaveBeenCalledWith('saved-id');
  });

  test('two properties make one variant per combination, each with its own stock', async () => {
    openDialog();
    fill('Name', 'Hoodie');
    fill('Preis', '45');
    await toggle(/^Varianten/);
    fill('Werte', 'M, L');
    await toggle(/^Zweite Eigenschaft/);
    fill('Bestand L · Schwarz', '3');
    expect(screen.getByText('Bestand · 3 Stück')).toBeInTheDocument();
    await click('Artikel anlegen');

    expect(savedDraft()).toMatchObject({ axis1: 'Größe', axis2: 'Farbe' });
    expect(savedDraft().variants).toEqual([
      { value1: 'M', value2: 'Schwarz', stock: 0, price_cents: null },
      { value1: 'L', value2: 'Schwarz', stock: 3, price_cents: null },
    ]);
  });

  test('a custom field needs a label, and a surcharge of at most 1,000 €', async () => {
    openDialog();
    fill('Name', 'Trikot');
    fill('Preis', '35');
    await click('Feld hinzufügen');
    await click('Artikel anlegen');
    expect(screen.getByText(/Bitte Bezeichnung angeben/)).toBeInTheDocument();

    fill('Bezeichnung', 'Nummer');
    await userEvent.click(screen.getByRole('radio', { name: 'Zahl' }));
    fill('Kleinste Zahl', '0');
    fill('Größte Zahl', '99');
    fill(/^Aufpreis/, '1001');
    await click('Artikel anlegen');
    expect(save).not.toHaveBeenCalled();

    fill(/^Aufpreis/, '5');
    await click('Artikel anlegen');
    expect(savedDraft().fields).toEqual([
      {
        id: undefined,
        label: 'Nummer',
        kind: 'number',
        required: true,
        max_length: null,
        min_value: 0,
        max_value: 99,
        options: [],
        price_cents: 500,
      },
    ]);
  });

  test('items of a group order have no stock', () => {
    openDialog({ round: { id: 'round', group: 'club' } as ShopRound });

    expect(screen.queryByText(/^Bestand/)).toBeNull();
  });
});

describe('ShopItemDialog: an existing item', () => {
  test('saves everything unchanged when nothing was edited', async () => {
    openDialog({ item: shirt });
    await click('Speichern');

    expect(savedDraft()).toMatchObject({ name: 'Trikot', description: 'Rot', price_cents: 3500, axis1: 'Schnitt' });
    expect(savedDraft().variants).toEqual([
      { value1: 'Kurz', value2: '', stock: 4, price_cents: null },
      { value1: 'Lang', value2: '', stock: 2, price_cents: 4200 },
    ]);
    expect(savedDraft().fields[0]).toMatchObject({ id: 'initials', kind: 'code', max_length: 2, price_cents: 300 });
    expect(save.mock.calls[0][0].files).toEqual({ kept: shirt.images, added: [], sizeChart: undefined });
  });

  test('a renamed value keeps its own price', async () => {
    openDialog({ item: shirt });
    fill('Werte', 'Kurz, Longsleeve');
    await click('Speichern');

    expect(savedDraft().variants[1]).toMatchObject({ value1: 'Longsleeve', price_cents: 4200 });
  });

  test('removes a photo and the size chart', async () => {
    openDialog({ item: shirt });
    await click('Foto 1 entfernen');
    await toggle(/^Größentabelle/);
    await click('Speichern');

    expect(save.mock.calls[0][0].files).toEqual({ kept: [shirt.images[1]], added: [], sizeChart: null });
  });

  test('archives after asking, and restores without asking', async () => {
    const { unmount } = openDialog({ item: shirt });
    await click('Archivieren');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(archive).toHaveBeenLastCalledWith({ id: 'shirt', archived: true });
    unmount();

    openDialog({ item: { ...shirt, archived_at: '2026-12-10T00:00:00Z' } });
    await click('Wiederherstellen');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(archive).toHaveBeenLastCalledWith({ id: 'shirt', archived: false });
  });
});
