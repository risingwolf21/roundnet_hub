import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';

const { map } = vi.hoisted(() => ({
  map: { click: (_: unknown) => {}, pick: (_: unknown) => {}, flyTo: vi.fn() },
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('react-leaflet', () => ({
  Marker: () => null,
  useMap: () => map,
  useMapEvents: ({ click }: { click: (event: unknown) => void }) => {
    map.click = click;
  },
}));
vi.mock('@/components/ui/map', () => ({
  Map: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  MapLocateControl: () => null,
  MapTileLayer: () => null,
  MapSearchControl: ({ onPlaceSelect }: { onPlaceSelect: (place: unknown) => void }) => {
    map.pick = onPlaceSelect;
    return null;
  },
}));

import SearchPlacesDialog from '@/features/events/dialogs/SearchPlacesDialog';

const onClose = vi.fn();
const show = () => render(<SearchPlacesDialog open onClose={onClose} payload={{} as never} />);
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

beforeEach(() => vi.clearAllMocks());

test('a found place is saved with its name, address and position', () => {
  show();
  expect(screen.queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument();
  act(() =>
    map.pick({
      properties: { name: 'Halle', street: 'Weg', housenumber: '3', postcode: '76131', city: 'Karlsruhe' },
      geometry: { coordinates: [8.4, 49] },
    })
  );
  save();
  expect(onClose).toHaveBeenCalledWith({ name: 'Halle', description: 'Weg 3, 76131 Karlsruhe', lat: 49, lon: 8.4 });
});

test('a tap on the map looks up the address; the name can be changed before saving', async () => {
  const address = { road: 'Weg', house_number: '3', postcode: '76131', city: 'Karlsruhe' };
  vi.stubGlobal('fetch', async () => ({ json: async () => ({ address }) }));
  show();
  await act(async () => map.click({ latlng: { lat: 49, lng: 8.4 } }));
  fireEvent.change(screen.getByDisplayValue('Weg 3'), { target: { value: 'Wiese' } });
  expect(map.flyTo).toHaveBeenCalledTimes(1); // typing a name must not move the map again
  save();
  expect(onClose).toHaveBeenCalledWith({ name: 'Wiese', description: 'Weg 3, 76131 Karlsruhe', lat: 49, lon: 8.4 });
  vi.unstubAllGlobals();
});
