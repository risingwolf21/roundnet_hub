import type { Announcement, AnnouncementDraft } from '@/repository/AnnouncementRepository';
import { endOfDay } from 'date-fns';

export const TITLE_MAX = 120;
export const BODY_MAX = 4000;

export type FormValues = {
  title: string;
  body: string;
  groupIds: string[];
  isEventLinked: boolean;
  eventId: string | null;
  pinnedUntil: Date | null;
  commentsEnabled: boolean;
};

export const initialValues = (announcement?: Announcement): FormValues => ({
  title: announcement?.title ?? '',
  body: announcement?.body ?? '',
  groupIds: announcement?.groups ?? [],
  isEventLinked: !!announcement?.event,
  eventId: announcement?.event ?? null,
  pinnedUntil: announcement?.pinned_until ? new Date(announcement.pinned_until) : null,
  commentsEnabled: announcement?.comments_enabled ?? true,
});

export type FormErrors = { title: boolean; body: boolean; groups: boolean; event: boolean };

/** Which parts can't be saved like this. The groups are fixed once an announcement is sent. */
export const findErrors = (values: FormValues, isEdit: boolean): FormErrors => ({
  title: values.title.trim().length === 0 || values.title.length > TITLE_MAX,
  body: values.body.length > BODY_MAX,
  groups: !isEdit && values.groupIds.length === 0,
  event: values.isEventLinked && !values.eventId,
});

export const toDraft = (values: FormValues): AnnouncementDraft => ({
  title: values.title.trim(),
  body: values.body.trim(),
  groups: values.groupIds,
  event: values.isEventLinked ? values.eventId : null,
  pinned_until: values.pinnedUntil ? endOfDay(values.pinnedUntil).toISOString() : null,
  comments_enabled: values.commentsEnabled,
});
