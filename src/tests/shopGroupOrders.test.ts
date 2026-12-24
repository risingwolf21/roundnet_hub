import { describe, expect, it } from 'vitest';
import { fieldError, FieldRule, defaultValue1, roundState, unitPrice } from '@/features/shop/shopForm';
import { supplierCsv } from '@/features/shop/supplierCsv';
import type { ShopItem, ShopOrder } from '@/repository/ShopRepository';

const rule = (r: Partial<FieldRule>): FieldRule => ({
  kind: 'text',
  required: true,
  max_length: null,
  min_value: null,
  max_value: null,
  options: [],
  ...r,
});

describe('round state', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');
  const base = { opened_at: null, closed_at: null, arrived_at: null, closes_at: '2026-12-08T12:00:00Z' };
  it.each([
    ['draft', base],
    ['open', { ...base, opened_at: '2026-12-01T00:00:00Z' }],
    ['closed', { ...base, opened_at: '2026-12-01T00:00:00Z', closes_at: '2026-12-07T11:00:00Z' }],
    ['closed', { ...base, opened_at: '2026-12-01T00:00:00Z', closed_at: '2026-12-07T10:00:00Z' }],
    [
      'arrived',
      {
        ...base,
        opened_at: '2026-12-01T00:00:00Z',
        closed_at: '2026-12-07T10:00:00Z',
        arrived_at: '2026-12-07T11:00:00Z',
      },
    ],
  ])('%s', (state, round) => {
    expect(roundState(round, now)).toBe(state);
  });
});

describe('custom field rules (same as shop_submit_round_order)', () => {
  it.each([
    [rule({}), '', 'required'],
    [rule({}), '  ', 'required'],
    [rule({ required: false }), '', null],
    [rule({ max_length: 4 }), 'Karl', null],
    [rule({ max_length: 4 }), 'Karla', 'tooLong'],
    [rule({ kind: 'number', min_value: 0, max_value: 99 }), '7', null],
    [rule({ kind: 'number', min_value: 0, max_value: 99 }), '100', 'range'],
    [rule({ kind: 'number' }), 'zehn', 'number'],
    [rule({ kind: 'number' }), '1.5', 'number'],
    [rule({ kind: 'choice', options: ['kurz', 'lang'] }), 'lang', null],
    [rule({ kind: 'choice', options: ['kurz', 'lang'] }), 'ohne', 'choice'],
    [rule({ kind: 'code', max_length: 2 }), 'yn', null],
    [rule({ kind: 'code', max_length: 2 }), '07', null],
    [rule({ kind: 'code', max_length: 2 }), 'ABC', 'tooLong'],
    [rule({ kind: 'code', max_length: 2 }), 'Ä', 'code'],
    [rule({ kind: 'code', max_length: 2 }), 'A B', 'code'],
  ] as const)('%j with %j → %j', (field, value, error) => {
    expect(fieldError(field, value)).toBe(error);
  });
});

describe('unit price', () => {
  const plain = { price_cents: null };
  const long = { price_cents: 4200 };
  const item = {
    price_cents: 3000,
    fields: [
      { id: 'f1', price_cents: 300 },
      { id: 'f2', price_cents: 0 },
    ],
  };
  it('adds the surcharge of filled fields only', () => {
    expect(unitPrice(item, plain, {})).toBe(3000);
    expect(unitPrice(item, plain, { f1: ' ' })).toBe(3000);
    expect(unitPrice(item, plain, { f1: 'YN', f2: 'x' })).toBe(3300);
  });
  it('takes the variant price when it has one', () => {
    expect(unitPrice(item, long, { f1: 'YN' })).toBe(4500);
    expect(unitPrice(item, undefined, {})).toBe(3000);
  });
});

describe('default choice', () => {
  const v = (value1: string, price_cents: number | null = null) => ({ value1, price_cents });
  it('picks the only value, or the one at the item price when others cost extra', () => {
    expect(defaultValue1([v('M')])).toBe('M');
    expect(defaultValue1([v('S'), v('M')])).toBeNull();
    expect(defaultValue1([v('Longsleeve', 4200), v('Trikot'), v('Tank Top', 3200)])).toBe('Trikot');
  });
});

describe('supplier CSV', () => {
  const jersey = {
    id: 'i1',
    name: 'Trikot',
    axis1: 'Größe',
    axis2: null,
    variants: [
      { id: 'v1', value1: 'S', value2: '', position: 0 },
      { id: 'v2', value1: 'M', value2: '', position: 1 },
    ],
    fields: [
      { id: 'f1', label: 'Name' },
      { id: 'f2', label: 'Nummer' },
    ],
  } as unknown as ShopItem;
  const cap = {
    id: 'i2',
    name: 'Cap',
    axis1: 'Farbe',
    axis2: null,
    variants: [{ id: 'v3', value1: 'Rot', value2: '', position: 0 }],
    fields: [],
  } as unknown as ShopItem;
  const order = (buyer: string, lines: object[], cancelled = false) =>
    ({ cancelled_at: cancelled ? 'x' : null, buyer: { displayName: buyer }, lines }) as unknown as ShopOrder;
  const line = (item: string, variant: string, quantity: number, fields: [string, string][] = []) => ({
    item,
    variant,
    quantity,
    item_name: item === 'i1' ? 'Trikot' : 'Cap',
    variant_label: '',
    fields: fields.map(([label, value]) => ({ field: label, label, value })),
  });

  it('writes one row per piece with axes, fields and buyer; cancelled orders are left out', () => {
    const csv = supplierCsv(
      [jersey, cap],
      [
        order('Karl', [
          line('i1', 'v2', 1, [
            ['Name', 'Karl'],
            ['Nummer', '7'],
          ]),
          line('i2', 'v3', 2),
        ]),
        order('Anna "A"', [
          line('i1', 'v1', 1, [
            ['Name', 'Anna; B'],
            ['Nummer', '10'],
          ]),
        ]),
        order('Tom', [line('i1', 'v1', 5)], true),
      ],
      { item: 'Artikel', buyer: 'Besteller' }
    );
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Artikel;Größe;Farbe;Name;Nummer;Besteller',
      'Cap;;Rot;;;Karl',
      'Cap;;Rot;;;Karl',
      'Trikot;S;;"Anna; B";10;"Anna ""A"""',
      'Trikot;M;;Karl;7;Karl',
      '',
    ]);
  });
});
