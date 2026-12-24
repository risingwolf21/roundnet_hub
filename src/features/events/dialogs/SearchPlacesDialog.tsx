import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Map, MapLocateControl, MapSearchControl, MapTileLayer } from '@/components/ui/map';
import { DialogProps } from '@/contexts/DialogsProvider';
import type { LatLng } from 'leaflet';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker } from 'react-leaflet';
import { toast } from 'sonner';
import { PlaceType } from '../types';
import { FlyTo, MapClick, UserMarker } from './searchPlaces/MapParts';
import { placeAt, placeFromSearch } from './searchPlaces/placeLookup';

const CITY_CENTERS: Record<string, [number, number]> = {
  'roundnet-karlsruhe': [49.0069, 8.4037],
  'munich-roundnet': [48.1351, 11.582],
};
const MAP_CENTER = CITY_CENTERS[import.meta.env.VITE_WEBSITE_PATH || 'roundnet-karlsruhe'];

/** Pick a place for an event: search for it or tap on the map, then adjust its name and address. */
const SearchPlacesDialog = ({ open, onClose }: DialogProps<PlaceType, PlaceType | null>) => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [place, setPlace] = useState<PlaceType | null>(null);
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);

  const pickOnMap = async ({ lat, lng }: LatLng) => {
    if (loading) return;
    setLoading(true);
    try {
      setPlace(await placeAt(lat, lng));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant={'fullscreen'}>
        <DialogBody className="p-0">
          <Map className="size-full" center={MAP_CENTER}>
            <MapTileLayer />
            <MapLocateControl
              className="absolute bottom-4 right-4"
              onLocationFound={(location) => setUserLocation(location.latlng)}
              onLocationError={(error) => toast.error(error.message)}
              watch
            />
            <MapSearchControl
              className="w-full left-0 top-0 p-2 bg-background"
              onPlaceSelect={(found) => setPlace(placeFromSearch(found))}
            />
            {place && <Marker position={[place.lat, place.lon]} />}
            {place && <FlyTo lat={place.lat} lon={place.lon} />}
            <MapClick onClick={pickOnMap} />
            {userLocation && <UserMarker position={userLocation} />}
          </Map>
        </DialogBody>
        <DialogFooter variant={'fullscreen'} className="flex flex-col w-full max-w-lg mx-auto p-4">
          <div className="w-full max-w-lg">
            {place ? (
              <PlaceFields place={place} onChange={setPlace} />
            ) : (
              <p className="text-center text-muted-foreground">{t('events.searchPlaces.hint')}</p>
            )}
            <div className="flex flex-row gap-2 w-full mt-4">
              <Button variant={'outline'} className={'flex-1'} onClick={() => onClose(null)}>
                {t('common.cancel')}
              </Button>
              {place && (
                <Button className={'flex-1'} onClick={() => onClose(place)}>
                  {t('common.save')}
                </Button>
              )}
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SearchPlacesDialog;

const PlaceFields = ({ place, onChange }: { place: PlaceType; onChange: (place: PlaceType) => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <Input
        placeholder={t('events.searchPlaces.name')}
        value={place.name}
        onChange={(event) => onChange({ ...place, name: event.target.value })}
        className="text-base font-semibold"
      />
      <Input
        placeholder={t('costs.description')}
        value={place.description ?? ''}
        onChange={(event) => onChange({ ...place, description: event.target.value })}
        className="text-base text-muted-foreground"
      />
    </div>
  );
};
