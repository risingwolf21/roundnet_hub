import { FullAttendance } from '@/types/supabaseTypes';
import { TFunction } from 'i18next';

export type CreateEventOption = 'UpdateSingle' | 'UpdateRecurrence' | 'InsertEvent';

export type CreateEventProps = {
  t: TFunction;
  eventToEdit: FullEvent | null;
  option: CreateEventOption;
};

export type PlaceType = {
  name: string;
  description: string | null;
  lat: number;
  lon: number;
};

export type SearchPlacesDialogProps = {
  open: boolean;
  handleClose: () => void;
  placeSelected: (place: PlaceType) => void;
};

export type EventAttendanceDialogProps = {
  open: boolean;
  index: number;
  setOpen: (value: boolean) => void;
  attendance: FullAttendance[];
  usersWithRequiredItem: { user: string; item: Item }[];
  acceptAttendance: (value: FullAttendance) => void;
};

/** Event columns that hold a date; changing one of them moves the occurrence. */
export const EVENT_DATE_FIELDS = [
  'startingDateTime',
  'endDateTime',
  'meetingDateTime',
  'answerDeadline',
  'answerStart',
] as const;

export type DeleteEventType = 'This Event' | 'This and following events';

export enum DeletionType {
  ThisEvent,
  ThisAndFollowingEvents,
}
