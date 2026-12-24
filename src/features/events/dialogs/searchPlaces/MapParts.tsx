import '@/styles/user-location.css';
import L, { type LatLng } from 'leaflet';
import { useEffect } from 'react';
import { Marker, useMap, useMapEvents } from 'react-leaflet';

/** Close enough to see single buildings. */
const PLACE_ZOOM = 18;

/** Moves the map to the chosen place. */
export const FlyTo = ({ lat, lon }: { lat: number; lon: number }) => {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lon], PLACE_ZOOM, { duration: 0.5 });
  }, [lat, lon, map]);
  return null;
};

export const MapClick = ({ onClick }: { onClick: (position: LatLng) => void }) => {
  useMapEvents({ click: (event) => onClick(event.latlng) });
  return null;
};

const userIcon = L.divIcon({
  className: 'user-location-marker',
  html: `<div class="pulse-marker"></div>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10], // the middle of the icon is on the position
});

/** The pulsing dot at the user's own position, always above the other markers. */
export const UserMarker = ({ position }: { position: LatLng }) => (
  <Marker position={[position.lat, position.lng]} icon={userIcon} zIndexOffset={1000} />
);
