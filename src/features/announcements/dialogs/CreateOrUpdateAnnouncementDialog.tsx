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
import { Announcement } from '@/repository/AnnouncementRepository';
import {
  useAnnouncementAudience,
  useCreateAnnouncement,
  useSaveAnnouncementImages,
  useUpdateAnnouncement,
} from '@/tanstack/announcements';
import { useEvents } from '@/tanstack/events';
import { Send } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ContentSection } from './announcementForm/ContentSection';
import { GroupsSection } from './announcementForm/GroupsSection';
import { ImagesSection } from './announcementForm/ImagesSection';
import { OptionsSection } from './announcementForm/OptionsSection';
import { useFormImages } from './announcementForm/useFormImages';
import { findErrors, type FormValues, initialValues, toDraft } from './announcementForm/values';

const FORM_ID = 'create-or-update-announcement-form';

type Payload = { announcement?: Announcement };

/**
 * Creates an announcement (and sends its push) or edits one; returns its id.
 *
 * Each card of the form is a file in announcementForm/. The values, what makes them invalid and what is saved are in
 * announcementForm/values.ts, the images in useFormImages.
 */
export const CreateOrUpdateAnnouncementDialog = ({
  payload: { announcement },
  open,
  onClose,
}: DialogProps<Payload, string>) => {
  const { t } = useTranslation();
  const isEdit = !!announcement;
  const [values, setValues] = useState(() => initialValues(announcement));
  const change = (changes: Partial<FormValues>) => setValues((previous) => ({ ...previous, ...changes }));
  const images = useFormImages(announcement);
  const { data: audience } = useAnnouncementAudience(isEdit ? [] : values.groupIds);
  // Loaded with the form, so that the list is there when the switch for the linked event is turned on.
  useEvents('upcoming');

  const createAnnouncement = useCreateAnnouncement();
  const updateAnnouncement = useUpdateAnnouncement();
  const saveImages = useSaveAnnouncementImages();
  const isSaving = createAnnouncement.isPending || updateAnnouncement.isPending || saveImages.isPending;

  // Nothing is marked as missing before the first try to save; a text that is too long is marked right away.
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = findErrors(values, isEdit);
  const shownErrors = isSubmitted ? errors : { title: false, groups: false, event: false, body: errors.body };

  /** Saves everything and returns the id of the announcement. */
  const save = async () => {
    const { groups, ...draft } = toDraft(values);
    const { kept, removed, added } = images.changes;
    if (!announcement) return createAnnouncement.mutateAsync({ ...draft, groups, files: added });

    await updateAnnouncement.mutateAsync({ id: announcement.id, draft });
    if (removed.length > 0 || added.length > 0) {
      await saveImages.mutateAsync({ id: announcement.id, kept, removed, added });
    }
    return announcement.id;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    setIsSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    try {
      onClose(await save());
    } catch {
      // The mutation cache shows the error toast; the form stays open.
    }
  };

  const submitLabel = () => {
    if (isEdit) return t('announcements.form.save');
    return audience ? t('announcements.form.sendTo', { count: audience }) : t('announcements.form.send');
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-[min(92dvh,52rem)] md:w-[min(calc(100%-3rem),40rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">
            {isEdit ? t('announcements.form.titleEdit') : t('announcements.form.titleCreate')}
          </DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="bg-muted/30 p-0">
          <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 p-3 pb-6">
            <GroupsSection
              groupIds={values.groupIds}
              onChange={(groupIds) => change({ groupIds })}
              isFixed={isEdit}
              audience={audience}
              hasError={shownErrors.groups}
            />
            <ContentSection values={values} change={change} errors={shownErrors} />
            <ImagesSection images={images.images} onAdd={images.add} onRemove={images.remove} />
            <OptionsSection values={values} change={change} hasEventError={shownErrors.event} />
          </form>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button type="submit" form={FORM_ID} size="lg" className="w-full" disabled={isSaving}>
            {isSaving && <Spinner />}
            {!isSaving && !isEdit && <Send />}
            {submitLabel()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
