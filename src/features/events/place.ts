import { PlaceType } from './types';

/** Name of an event's place, which is saved as JSON text; undefined when there is none. */
export const placeName = (place: string | null): string | undefined => {
  try {
    return (JSON.parse(place ?? '{}') as Partial<PlaceType>).name?.trim();
  } catch {
    return undefined;
  }
};

/** Google Maps route to a place: by coordinates, or by its text when there are none. */
export const routeUrl = (place: PlaceType | string) => {
  const destination = typeof place === 'string' ? place : `${place.lat},${place.lon}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
};
