import { supabase } from '@/lib/supabase';

const BUCKET = 'event-comment';
const SIGNED_URL_SECONDS = 60 * 60;

/** Photos and reactions of the event chat; the messages themselves are in EventRepository. */
export const EventChatRepository = {
  /** Uploads a JPEG into the event's folder; returns its path for the message. */
  async uploadPhoto(eventId: string, file: Blob): Promise<string> {
    const path = `${eventId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: 'image/jpeg' });
    if (error) throw error;
    return path;
  },

  /** Best effort: whatever fails here is removed by the nightly cleanup. */
  async removePhotos(paths: string[]): Promise<void> {
    if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths);
  },

  /** The photos with URLs that work for an hour; files that are gone are left out. */
  async fetchPhotos(paths: string[]): Promise<{ id: string; url: string }[]> {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    if (error) throw error;
    return data.flatMap(({ path, signedUrl }) => (path && signedUrl ? [{ id: path, url: signedUrl }] : []));
  },

  /** One reaction per person: `current` is the caller's reaction; picking it again removes it. */
  async react(commentId: string, userId: string, emoji: string, current: string | null): Promise<void> {
    const reactions = supabase.from('event_comment_reactions');
    if (current === emoji) await reactions.delete().eq('comment', commentId).eq('user', userId).throwOnError();
    else if (current) await reactions.update({ emoji }).eq('comment', commentId).eq('user', userId).throwOnError();
    else await reactions.insert({ comment: commentId, user: userId, emoji }).throwOnError();
  },
};
