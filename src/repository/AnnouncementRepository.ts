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
};

export type AnnouncementDraft = {
  title: string;
  body: string;
  groups: string[];
  event: string | null;
  pinned_until: string | null;
};

export type AnnouncementReader = { user_id: string; display_name: string; avatar_url: string | null; read_at: string | null };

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
});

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
    const { data } = await supabase.from('announcements_user_view').select('*').eq('id', id).maybeSingle().throwOnError();
    return data ? toAnnouncement(data) : null;
  },

  /** Creates it and sends the push to the groups' members; returns the new id. */
  async create(draft: AnnouncementDraft): Promise<string> {
    const { data } = await supabase
      .rpc('create_announcement', {
        p_title: draft.title,
        p_body: draft.body,
        p_groups: draft.groups,
        p_event: draft.event ?? undefined,
        p_pinned_until: draft.pinned_until ?? undefined,
      })
      .throwOnError();
    return data as string;
  },

  /** Groups can't change after sending: the push already went to their members. */
  async update(id: string, draft: Omit<AnnouncementDraft, 'groups'>): Promise<void> {
    await supabase
      .from('announcements')
      .update({ title: draft.title, body: draft.body, event: draft.event, pinned_until: draft.pinned_until })
      .eq('id', id)
      .throwOnError();
  },

  async remove(id: string): Promise<void> {
    await supabase.from('announcements').delete().eq('id', id).throwOnError();
  },

  async markRead(id: string): Promise<void> {
    await supabase.rpc('mark_announcement_read', { p_announcement: id }).throwOnError();
  },

  /** Only for the author and the admins of its groups. */
  async fetchReadStatus(id: string): Promise<AnnouncementReader[]> {
    const { data } = await supabase.rpc('announcement_read_status', { p_announcement: id }).throwOnError();
    return (data ?? []).map((r) => ({ ...r, avatar_url: r.avatar_url ?? null, read_at: r.read_at ?? null }));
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
    return new Set((data ?? []).map((x) => x.user)).size;
  },
};
