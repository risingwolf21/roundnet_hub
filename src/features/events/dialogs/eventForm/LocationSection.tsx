import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Map, MapPin, Pencil, Trash2 } from 'lucide-react';
import { lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { PlaceType } from '../../types';
import { FormSection } from '../EventFormParts';
import { EventSectionProps } from './eventDraft';

const SearchPlacesDialog = lazy(() => import('../SearchPlacesDialog'));

/** The place, picked on a map. The event stores it as JSON text. */
export const LocationSection = ({ event, changeEvent }: EventSectionProps) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const place = event.place ? (JSON.parse(event.place) as PlaceType) : null;

  const pickPlace = async () => {
    const picked = await dialogs.open(SearchPlacesDialog);
    if (!picked) return;
    const { name, description, lat, lon } = picked;
    changeEvent({ place: JSON.stringify({ name, description, lat, lon }) });
  };

  return (
    <FormSection icon={MapPin} title={t('events.creation.location')}>
      {place ? (
        <div className="flex items-center gap-3 rounded-lg border bg-background p-3">
          <MapPin className="size-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{place.name}</div>
            {place.description && <div className="truncate text-xs text-muted-foreground">{place.description}</div>}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            aria-label={t('events.creation.changeLocation')}
            onClick={pickPlace}
          >
            <Pencil />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            aria-label={t('events.creation.removeLocation')}
            onClick={() => changeEvent({ place: null })}
          >
            <Trash2 />
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" className="h-14 w-full border-dashed" onClick={pickPlace}>
          <Map />
          {t('events.creation.chooseLocation')}
        </Button>
      )}
    </FormSection>
  );
};
