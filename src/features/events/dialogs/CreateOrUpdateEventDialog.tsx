import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { DialogProps } from '@/contexts/DialogsProvider';
import { Info } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { EventTable } from 'types/supabase';
import { CreateEventOption } from '../types';
import { BasicsSection } from './eventForm/BasicsSection';
import { BringItemsSection } from './eventForm/BringItemsSection';
import { DateTimeSection } from './eventForm/DateTimeSection';
import { createEmptyEvent } from './eventForm/eventDraft';
import { findEventProblems } from './eventForm/eventProblems';
import { ExtrasSection } from './eventForm/ExtrasSection';
import { LocationSection } from './eventForm/LocationSection';
import { RecurrenceSection } from './eventForm/RecurrenceSection';
import { RegistrationSection } from './eventForm/RegistrationSection';
import { useSaveEvent } from './eventForm/useSaveEvent';

const FORM_ID = 'create-or-update-event-form';

type CreateEventProps = {
  /** The event to change; none to create one. */
  event?: EventTable | null;
  eventGroup?: Group | null;
  option: CreateEventOption;
  items?: BringItems[];
};

/**
 * The form to create or change an event. This file holds the edited event and puts the sections together.
 * In `eventForm/`: one file per section, `eventProblems` with the rules an event must follow, and
 * `useSaveEvent`, which stores the event or its series.
 */
export const CreateOrUpdateEventDialog = ({
  payload: { event: originalEvent, eventGroup, option, items = [] },
  open,
  onClose,
}: DialogProps<CreateEventProps>) => {
  const { t } = useTranslation();
  const [event, setEvent] = useState<EventTable>(() => originalEvent ?? createEmptyEvent());
  const [bringItems, setBringItems] = useState(items);
  const [triedToSave, setTriedToSave] = useState(false);
  const { saveEvent, isSaving } = useSaveEvent(option, originalEvent);
  const problems = findEventProblems(event);

  const changeEvent = (changes: Partial<EventTable>) => setEvent((previous) => ({ ...previous, ...changes }));

  const handleSubmit = async (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    if (isSaving) return;
    setTriedToSave(true);

    if (problems.length > 0) {
      toast.error(t(`events.creation.${problems[0]}`));
      return;
    }
    if (await saveEvent(event, bringItems)) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      {/* Phones: full screen. Tablets and laptops: a centred window, from 1024 px with the topics in two columns. */}
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-[min(92dvh,60rem)] md:w-[min(calc(100%-3rem),42rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10 lg:w-[min(calc(100%-3rem),64rem)]"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">
            {originalEvent ? t('events.editEvent') : t('events.creation.titleCreate')}
          </DialogTitle>
          <DialogClose />
        </DialogHeader>

        <DialogBody className="bg-muted/30 p-0">
          <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 p-3 pb-6">
            {option === 'UpdateSingle' && <InfoAlert text={t('events.creation.editingSingle')} />}
            {option === 'UpdateRecurrence' && <InfoAlert text={t('events.creation.editingFollowing')} />}

            <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start">
              <div className="flex flex-col gap-3">
                <BasicsSection
                  event={event}
                  changeEvent={changeEvent}
                  eventGroup={eventGroup}
                  problems={triedToSave ? problems : []}
                />
                <DateTimeSection event={event} changeEvent={changeEvent} problems={problems} />
              </div>

              <div className="flex flex-col gap-3">
                <LocationSection event={event} changeEvent={changeEvent} />
                {option !== 'UpdateSingle' && <RecurrenceSection event={event} changeEvent={changeEvent} />}
                <RegistrationSection event={event} changeEvent={changeEvent} problems={problems} />
                <ExtrasSection event={event} changeEvent={changeEvent} />
                <BringItemsSection eventId={event.id} bringItems={bringItems} onChange={setBringItems} />
              </div>
            </div>
          </form>
        </DialogBody>

        <DialogFooter variant="fullscreen">
          <Button type="submit" form={FORM_ID} className="w-full md:w-auto md:min-w-48" disabled={isSaving}>
            {isSaving && <Spinner />}
            {originalEvent ? t('common.save') : t('events.creation.createEvent')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const InfoAlert = ({ text }: { text: string }) => (
  <Alert variant="info">
    <Info />
    <AlertDescription>{text}</AlertDescription>
  </Alert>
);
