import { supabase } from '@/lib/supabase';
import { Database } from '@/types/supabase-generated.types';

type ViewRow = Database['public']['Views']['announcements_user_view']['Row'];

/** An announcement as the signed-in person sees it (announcements_user_view). */
export type Announcement = {
  id: string;
  author: string | null;
  author_name: string | null;
  author_avatar: string | null;
  title: string;
  body: string;
  event: string | null;
  pinned_until: string | null;
  created_at: string;
  edited_at: string | null;
  groups: string[];
  read_at: string | null;
  /** Not opened yet and at most 14 days old. */
  is_new: boolean;
  is_pinned: boolean;
  /** The author, an admin of one of its groups, or supabase.admin. */
  can_manage: boolean;
  comments_enabled: boolean;
  comment_count: number;
};

export type AnnouncementDraft = {
  title: string;
  body: string;
  groups: string[];
  event: string | null;
  pinned_until: string | null;
  comments_enabled: boolean;
};

/** A stored image with a signed URL (private bucket `announcement`, valid for an hour). */
export type AnnouncementImage = { id: string; path: string; position: number; url: string };

const IMAGE_BUCKET = 'announcement';
const SIGNED_URL_SECONDS = 60 * 60;

/** Signed URLs by path; paths the reader may not open are left out. */
const signImages = async (paths: string[]): Promise<Map<string, string>> => {
  if (paths.length === 0) return new Map();
  const { data, error } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
  if (error) throw error;
  return new Map(data.filter((row) => row.signedUrl && row.path).map((row) => [row.path!, row.signedUrl!]));
};

export type AnnouncementReader = {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  read_at: string | null;
};

const toAnnouncement = (row: ViewRow): Announcement => ({
  id: row.id!,
  author: row.author,
  author_name: row.author_name,
  author_avatar: row.author_avatar,
  title: row.title ?? '',
  body: row.body ?? '',
  event: row.event,
  pinned_until: row.pinned_until,
  created_at: row.created_at!,
  edited_at: row.edited_at,
  groups: row.groups ?? [],
  read_at: row.read_at,
  is_new: !!row.is_new,
  is_pinned: !!row.is_pinned,
  can_manage: !!row.can_manage,
  comments_enabled: row.comments_enabled ?? true,
  comment_count: row.comment_count ?? 0,
});

/** The six reactions, in picker order (the database allows only these). */
export const ANNOUNCEMENT_REACTIONS = ['👍', '❤️', '😂', '😮', '💪', '🎉'] as const;

export type AnnouncementReaction = { user_id: string; display_name: string; avatar_url: string | null; emoji: string };

type CommentUser = { id: string; displayName: string; name: string; avatarUrl: string | null };

export type AnnouncementComment = {
  id: string;
  comment: string;
  reply_to: string | null;
  created_at: string;
  user: CommentUser;
};

export const AnnouncementRepository = {
  /** Pinned first, then newest first. */
  async fetchAll(): Promise<Announcement[]> {
    const { data } = await supabase
      .from('announcements_user_view')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200)
      .throwOnError();
    return (data ?? []).map(toAnnouncement);
  },

  async fetchOne(id: string): Promise<Announcement | null> {
    const { data } = await supabase
      .from('announcements_user_view')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .throwOnError();
    return data ? toAnnouncement(data) : null;
  },

  /** Creates it and sends the push to the groups' members; returns the new id. Images must already be uploaded into `<id>/`. */
  async create(draft: AnnouncementDraft, id?: string, images: string[] = []): Promise<string> {
    const { data } = await supabase
      .rpc('create_announcement', {
        p_title: draft.title,
        p_body: draft.body,
        p_groups: draft.groups,
        p_event: draft.event ?? undefined,
        p_pinned_until: draft.pinned_until ?? undefined,
        p_id: id,
        p_images: images,
      })
      .throwOnError();
    // create_announcement has no comments switch; turning it off is a follow-up update.
    if (!draft.comments_enabled) {
      await supabase
        .from('announcements')
        .update({ comments_enabled: false })
        .eq('id', data as string)
        .throwOnError();
    }
    return data as string;
  },

  /** Groups can't change after sending: the push already went to their members. */
  async update(id: string, draft: Omit<AnnouncementDraft, 'groups'>): Promise<void> {
    await supabase
      .from('announcements')
      .update({
        title: draft.title,
        body: draft.body,
        event: draft.event,
        pinned_until: draft.pinned_until,
        comments_enabled: draft.comments_enabled,
      })
      .eq('id', id)
      .throwOnError();
  },

  /** Deletes it, then its image files (rows go with the announcement; files left behind are cleaned up nightly). */
  async remove(id: string): Promise<void> {
    const { data: images } = await supabase
      .from('announcement_images')
      .select('path')
      .eq('announcement', id)
      .throwOnError();
    await supabase.from('announcements').delete().eq('id', id).throwOnError();
    await AnnouncementRepository.removeImageFiles((images ?? []).map((image) => image.path));
  },

  async fetchImages(id: string): Promise<AnnouncementImage[]> {
    const { data } = await supabase
      .from('announcement_images')
      .select('id, path, position')
      .eq('announcement', id)
      .order('position')
      .throwOnError();
    const urls = await signImages((data ?? []).map((row) => row.path));
    return (data ?? []).filter((row) => urls.has(row.path)).map((row) => ({ ...row, url: urls.get(row.path)! }));
  },

  /** Signed URL of the first image per announcement, for the list. */
  async fetchThumbnails(): Promise<Record<string, string>> {
    const { data } = await supabase
      .from('announcement_images')
      .select('announcement, path')
      .eq('position', 0)
      .throwOnError();
    const urls = await signImages((data ?? []).map((row) => row.path));
    return Object.fromEntries(
      (data ?? []).filter((row) => urls.has(row.path)).map((row) => [row.announcement, urls.get(row.path)!])
    );
  },

  /** Uploads a JPEG into the announcement's folder; returns its path. */
  async uploadImage(announcementId: string, file: Blob): Promise<string> {
    const path = `${announcementId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, { contentType: 'image/jpeg' });
    if (error) throw error;
    return path;
  },

  /** Best effort: whatever fails here is removed by the nightly cleanup. */
  async removeImageFiles(paths: string[]): Promise<void> {
    if (paths.length > 0) await supabase.storage.from(IMAGE_BUCKET).remove(paths);
  },

  async addImages(announcementId: string, images: { path: string; position: number }[]): Promise<void> {
    if (images.length === 0) return;
    await supabase
      .from('announcement_images')
      .insert(images.map((image) => ({ ...image, announcement: announcementId })))
      .throwOnError();
  },

  /** Deletes the rows, then the files. */
  async deleteImages(images: AnnouncementImage[]): Promise<void> {
    if (images.length === 0) return;
    await supabase
      .from('announcement_images')
      .delete()
      .in(
        'id',
        images.map((image) => image.id)
      )
      .throwOnError();
    await AnnouncementRepository.removeImageFiles(images.map((image) => image.path));
  },

  async markRead(id: string): Promise<void> {
    await supabase.rpc('mark_announcement_read', { p_announcement: id }).throwOnError();
  },

  /** Only for the author and the admins of its groups. */
  async fetchReadStatus(id: string): Promise<AnnouncementReader[]> {
    const { data } = await supabase.rpc('announcement_read_status', { p_announcement: id }).throwOnError();
    return (data ?? []).map((row) => ({ ...row, avatar_url: row.avatar_url ?? null, read_at: row.read_at ?? null }));
  },

  /** Distinct full members of the groups except the author: the number of people a new announcement reaches. */
  async fetchAudienceSize(groupIds: string[], authorId: string): Promise<number> {
    if (groupIds.length === 0) return 0;
    const { data } = await supabase
      .from('group_user_mapping')
      .select('user')
      .in('group', groupIds)
      .in('role', ['user', 'admin'])
      .neq('user', authorId)
      .throwOnError();
    return new Set((data ?? []).map((row) => row.user)).size;
  },

  async fetchReactions(id: string): Promise<AnnouncementReaction[]> {
    const { data } = await supabase
      .from('announcement_reactions')
      .select('emoji, created_at, user(id, displayName, name, avatarUrl)')
      .eq('announcement', id)
      .order('created_at')
      .returns<{ emoji: string; user: CommentUser }[]>()
      .throwOnError();
    return (data ?? []).map((row) => ({
      user_id: row.user.id,
      display_name: row.user.displayName || row.user.name,
      avatar_url: row.user.avatarUrl,
      emoji: row.emoji,
    }));
  },

  /** One reaction per person: `current` is the caller's reaction; picking it again removes it. */
  async react(id: string, userId: string, emoji: string, current: string | null): Promise<void> {
    const own = supabase.from('announcement_reactions');
    if (current === emoji) await own.delete().eq('announcement', id).eq('user', userId).throwOnError();
    else if (current) await own.update({ emoji }).eq('announcement', id).eq('user', userId).throwOnError();
    else await own.insert({ announcement: id, user: userId, emoji }).throwOnError();
  },

  /** Oldest first, like a conversation. */
  async fetchComments(id: string): Promise<AnnouncementComment[]> {
    const { data } = await supabase
      .from('announcement_comments')
      .select('id, comment, reply_to, created_at, user(id, displayName, name, avatarUrl)')
      .eq('announcement', id)
      .order('created_at')
      .returns<AnnouncementComment[]>()
      .throwOnError();
    return data ?? [];
  },

  async addComment(id: string, userId: string, comment: string, replyTo: string | null): Promise<void> {
    await supabase
      .from('announcement_comments')
      .insert({ announcement: id, user: userId, comment, reply_to: replyTo })
      .throwOnError();
  },

  async removeComment(commentId: string): Promise<void> {
    await supabase.from('announcement_comments').delete().eq('id', commentId).throwOnError();
  },
};
