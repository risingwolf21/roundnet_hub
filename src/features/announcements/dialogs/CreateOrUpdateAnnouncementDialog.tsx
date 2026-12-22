import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { DialogProps, useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { FieldHint, FormSection, ToggleRow } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { Announcement, AnnouncementImage } from '@/repository/AnnouncementRepository';
import {
  useAnnouncementAudience,
  useAnnouncementImages,
  useCreateAnnouncement,
  useSaveAnnouncementImages,
  useUpdateAnnouncement,
} from '@/tanstack/announcements';
import { useEvents } from '@/tanstack/events';
import { useGroups } from '@/tanstack/groups';
import { addDays, endOfDay, format } from 'date-fns';
import {
  CalendarDays,
  ChevronRight,
  ImageIcon,
  Info,
  Plus,
  Send,
  SlidersHorizontal,
  Type,
  Users,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

const FORM_ID = 'create-or-update-announcement-form';
const TITLE_MAX = 120;
const BODY_MAX = 4000;
const MAX_IMAGES = 4;

/** A stored image, or a newly picked file shown from an object URL until it is saved. */
type FormImage = { key: string; url: string; stored?: AnnouncementImage; file?: File };

type Payload = { announcement?: Announcement };

/** Creates an announcement (and sends its push) or edits one; returns its id. Groups are fixed once sent. */
export const CreateOrUpdateAnnouncementDialog = ({
  payload: { announcement },
  open,
  onClose,
}: DialogProps<Payload, string>) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { hasPerm } = useGrants();
  const { data: allGroups = [] } = useGroups();
  const { data: upcoming = [] } = useEvents('upcoming');
  const createAnnouncement = useCreateAnnouncement();
  const updateAnnouncement = useUpdateAnnouncement();
  const saveImages = useSaveAnnouncementImages();

  const editing = !!announcement;
  const [title, setTitle] = useState(announcement?.title ?? '');
  const [body, setBody] = useState(announcement?.body ?? '');
  const [groupIds, setGroupIds] = useState<string[]>(announcement?.groups ?? []);
  const [linkEvent, setLinkEvent] = useState(!!announcement?.event);
  const [eventId, setEventId] = useState<string | null>(announcement?.event ?? null);
  const [pinnedUntil, setPinnedUntil] = useState<Date | null>(() =>
    announcement?.pinned_until ? new Date(announcement.pinned_until) : null
  );
  const [commentsEnabled, setCommentsEnabled] = useState(announcement?.comments_enabled ?? true);
  const [submitted, setSubmitted] = useState(false);
  const { data: storedImages = [] } = useAnnouncementImages(announcement?.id ?? '', !!announcement);
  // null until the images are changed: shows the stored ones as they load.
  const [changedImages, setChangedImages] = useState<FormImage[] | null>(null);
  const images: FormImage[] = changedImages ?? storedImages.map((x) => ({ key: x.id, url: x.url, stored: x }));
  const objectUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const { data: audience } = useAnnouncementAudience(editing ? [] : groupIds);
  const saving = createAnnouncement.isPending || updateAnnouncement.isPending || saveImages.isPending;

  const titleError = submitted && (title.trim().length === 0 || title.length > TITLE_MAX);
  const bodyError = body.length > BODY_MAX;
  const groupError = submitted && !editing && groupIds.length === 0;
  const eventError = submitted && linkEvent && !eventId;
  const linkedEvent = upcoming.find((x) => x.id === eventId);

  const addGroup = async () => {
    const group = await dialogs.selectGroup(groupIds, null, { fullMemberOnly: !hasPerm('supabase.admin') });
    if (group) setGroupIds((prev) => [...prev, group.id]);
  };

  const pickEvent = async () => {
    const id = await dialogs.selectSingleOption(
      upcoming.map((x) => ({ value: x.id, label: `${format(new Date(x.startingDateTime), 'dd.MM.')} · ${x.title}` })),
      eventId
    );
    if (id) setEventId(id);
  };

  const addImages = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const room = MAX_IMAGES - images.length;
    if (files.length > room) toast.info(t('announcements.images.tooMany', { max: MAX_IMAGES }));
    const added = files.slice(0, room).map((file) => {
      const url = URL.createObjectURL(file);
      objectUrls.current.push(url);
      return { key: url, url, file };
    });
    setChangedImages([...images, ...added]);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    setSubmitted(true);
    if (
      title.trim().length === 0 ||
      title.length > TITLE_MAX ||
      bodyError ||
      (!editing && groupIds.length === 0) ||
      (linkEvent && !eventId)
    )
      return;

    const draft = {
      title: title.trim(),
      body: body.trim(),
      event: linkEvent ? eventId : null,
      pinned_until: pinnedUntil ? endOfDay(pinnedUntil).toISOString() : null,
      comments_enabled: commentsEnabled,
    };
    const files = images.flatMap((x) => (x.file ? [x.file] : []));
    try {
      if (announcement) {
        await updateAnnouncement.mutateAsync({ id: announcement.id, draft });
        const removed = storedImages.filter((s) => !images.some((x) => x.stored?.id === s.id));
        if (removed.length > 0 || files.length > 0) {
          const kept = images.flatMap((x) => (x.stored ? [x.stored] : []));
          await saveImages.mutateAsync({ id: announcement.id, kept, removed, added: files });
        }
        onClose(announcement.id);
      } else {
        onClose(await createAnnouncement.mutateAsync({ ...draft, groups: groupIds, files }));
      }
    } catch {
      // The mutation cache shows the error toast; the form stays open.
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-[min(92dvh,52rem)] md:w-[min(calc(100%-3rem),40rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">
            {editing ? t('announcements.form.titleEdit') : t('announcements.form.titleCreate')}
          </DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="bg-muted/30 p-0">
          <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 p-3 pb-6">
            <FormSection icon={Users} title={t('announcements.form.groups')}>
              {editing ? (
                <Alert variant="info">
                  <Info />
                  <AlertDescription>{t('announcements.form.groupsFixed')}</AlertDescription>
                </Alert>
              ) : (
                <p className="-mt-2 text-xs text-muted-foreground">{t('announcements.form.groupsHint')}</p>
              )}
              <div className="flex flex-wrap gap-2">
                {groupIds.map((id) => {
                  const group = allGroups.find((g) => g.id === id);
                  return (
                    <span
                      key={id}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted pr-1 pl-3 text-sm font-medium"
                    >
                      <span className="size-2 rounded-full" style={{ backgroundColor: group?.color }} />
                      {group?.name ?? '…'}
                      {!editing && (
                        <button
                          type="button"
                          className="flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-background"
                          aria-label={t('announcements.form.removeGroup', { group: group?.name ?? '' })}
                          onClick={() => setGroupIds((prev) => prev.filter((x) => x !== id))}
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </span>
                  );
                })}
                {!editing && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={cn('h-8 rounded-full border-dashed', groupError && 'border-destructive')}
                    onClick={addGroup}
                  >
                    <Plus />
                    {t('announcements.form.addGroup')}
                  </Button>
                )}
              </div>
              {groupError && <FieldHint error>{t('announcements.form.groupRequired')}</FieldHint>}
              {!editing && audience !== undefined && groupIds.length > 0 && (
                <FieldHint>{t('announcements.form.audience', { count: audience })}</FieldHint>
              )}
            </FormSection>

            <FormSection icon={Type} title={t('announcements.form.content')}>
              <Field className="gap-1.5" data-invalid={titleError}>
                <FieldLabel htmlFor="announcement-title">{t('announcements.form.titleLabel')}</FieldLabel>
                <Input
                  id="announcement-title"
                  placeholder={t('announcements.form.titlePlaceholder')}
                  aria-invalid={titleError}
                  maxLength={TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                {titleError && <FieldHint error>{t('announcements.form.titleRequired')}</FieldHint>}
              </Field>
              <Field className="gap-1.5" data-invalid={bodyError}>
                <FieldLabel htmlFor="announcement-body">{t('announcements.form.bodyLabel')}</FieldLabel>
                <Textarea
                  id="announcement-body"
                  placeholder={t('announcements.form.bodyPlaceholder')}
                  className="min-h-32"
                  aria-invalid={bodyError}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <FieldHint error={bodyError}>
                  {t('announcements.form.bodyHint', { count: body.length, max: BODY_MAX })}
                </FieldHint>
              </Field>
            </FormSection>

            <FormSection
              icon={ImageIcon}
              title={t('announcements.images.title', { count: images.length, max: MAX_IMAGES })}
            >
              <div className="flex flex-wrap gap-2">
                {images.map((image, i) => (
                  <div key={image.key} className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <img
                      src={image.url}
                      alt={t('announcements.images.alt', { index: i + 1 })}
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      className="absolute top-0.5 right-0.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
                      aria-label={t('announcements.images.remove', { index: i + 1 })}
                      onClick={() => setChangedImages(images.filter((x) => x.key !== image.key))}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
                {images.length < MAX_IMAGES && (
                  <label className="flex size-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed bg-muted/40 text-[11px] font-semibold focus-within:ring-2 focus-within:ring-ring">
                    <Plus className="size-4" />
                    {t('announcements.images.add')}
                    <input
                      id="announcement-images"
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={addImages}
                    />
                  </label>
                )}
              </div>
              {images.length === 0 && <FieldHint>{t('announcements.images.hint', { max: MAX_IMAGES })}</FieldHint>}
            </FormSection>

            <FormSection icon={SlidersHorizontal} title={t('announcements.form.options')}>
              <ToggleRow
                id="announcement-link-event"
                title={t('announcements.form.linkEvent')}
                description={t('announcements.form.linkEventHint')}
                checked={linkEvent}
                onCheckedChange={setLinkEvent}
              >
                <button
                  type="button"
                  className={cn(
                    'flex items-center gap-3 rounded-lg border bg-background px-3 py-2.5 text-left',
                    eventError && 'border-destructive'
                  )}
                  onClick={pickEvent}
                >
                  <CalendarDays className="size-4 text-muted-foreground" />
                  <span className={cn('flex-1 truncate text-sm', !eventId && 'text-muted-foreground')}>
                    {eventId
                      ? (linkedEvent?.title ?? t('announcements.form.eventChosen'))
                      : t('announcements.form.chooseEvent')}
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </button>
                {eventError && <FieldHint error>{t('announcements.form.eventRequired')}</FieldHint>}
              </ToggleRow>
              <ToggleRow
                id="announcement-pin"
                title={t('announcements.form.pin')}
                description={t('announcements.form.pinHint')}
                checked={pinnedUntil !== null}
                onCheckedChange={(checked) => setPinnedUntil(checked ? addDays(new Date(), 7) : null)}
              >
                <DatePicker
                  id="announcement-pinned-until"
                  placeholder={t('announcements.form.pinUntil')}
                  className="w-full"
                  value={pinnedUntil ?? undefined}
                  onValueChange={(date) => date && setPinnedUntil(date)}
                />
              </ToggleRow>
              <ToggleRow
                id="announcement-comments"
                title={t('announcements.comments.allow')}
                description={t('announcements.comments.allowHint')}
                checked={commentsEnabled}
                onCheckedChange={setCommentsEnabled}
              />
            </FormSection>
          </form>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button type="submit" form={FORM_ID} size="lg" className="w-full" disabled={saving}>
            {saving ? <Spinner /> : !editing && <Send />}
            {editing
              ? t('announcements.form.save')
              : audience
                ? t('announcements.form.sendTo', { count: audience })
                : t('announcements.form.send')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
