import type { PlaceType } from '@/features/events/types';
import type { PlaceFeature } from '@/components/ui/place-autocomplete';
import i18n from 'i18next';

type Address = { name?: string; street?: string; houseNumber?: string; postcode?: string; city?: string };

/** A hit of the search field on the map. */
export const placeFromSearch = ({ properties, geometry }: PlaceFeature): PlaceType => ({
  ...nameAndAddress({ ...properties, houseNumber: properties.housenumber }),
  lon: geometry.coordinates[0],
  lat: geometry.coordinates[1],
});

/** Asks OpenStreetMap what is at a point on the map. */
export async function placeAt(lat: number, lon: number): Promise<PlaceType> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&addressdetails=1&accept-language=de`
  );
  const found = await response.json();
  const { road, house_number, postcode, city } = found.address || found;
  return { ...nameAndAddress({ name: found.name, street: road, houseNumber: house_number, postcode, city }), lat, lon };
}

/** A place without a name is called by its street, then by its address. */
function nameAndAddress({ name, street, houseNumber, postcode, city }: Address) {
  const streetLine = street && houseNumber ? `${street} ${houseNumber}` : street;
  const cityLine = postcode && city ? `${postcode} ${city}` : city;
  const address = [streetLine, cityLine].filter(Boolean).join(', ');
  return {
    name: name || streetLine || address || i18n.t('events.searchPlaces.unnamedPlace'),
    description: address || null,
  };
}
