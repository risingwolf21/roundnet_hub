import { useGrants } from '@/features/auth/GrantsContext';
import { queryClient } from '@/lib/queryClient';
import { compressImage } from '@/features/announcements/imageResize';
import {
  Announcement,
  AnnouncementComment,
  AnnouncementDraft,
  AnnouncementImage,
  AnnouncementRepository,
} from '@/repository/AnnouncementRepository';
import { useMutation, useQuery } from '@tanstack/react-query';

export const announcementKeys = {
  all: ['announcements'] as const,
  list: () => [...announcementKeys.all, 'list'] as const,
  detail: (id: string) => [...announcementKeys.all, 'detail', id] as const,
  readStatus: (id: string) => [...announcementKeys.all, 'readStatus', id] as const,
  audience: (groupIds: string[]) => [...announcementKeys.all, 'audience', [...groupIds].sort()] as const,
  images: (id: string) => [...announcementKeys.all, 'images', id] as const,
  thumbnails: () => [...announcementKeys.all, 'thumbnails'] as const,
  reactions: (id: string) => [...announcementKeys.all, 'reactions', id] as const,
  comments: (id: string) => [...announcementKeys.all, 'comments', id] as const,
};

export const useAnnouncements = (enabled = true) =>
  useQuery({
    queryKey: announcementKeys.list(),
    queryFn: () => AnnouncementRepository.fetchAll(),
    enabled,
    refetchOnWindowFocus: true,
  });

/** Unread announcements of the last 14 days, for the sidebar badge and the home page. */
export const useNewAnnouncements = () => {
  const { hasFeat } = useGrants();
  const { data = [] } = useAnnouncements(hasFeat('announcements'));
  return data.filter((row) => row.is_new);
};

export const useAnnouncement = (id: string) =>
  useQuery({
    queryKey: announcementKeys.detail(id),
    queryFn: () => AnnouncementRepository.fetchOne(id),
    refetchOnWindowFocus: true,
    // Show the row from the list right away while the detail loads.
    placeholderData: () =>
      queryClient.getQueryData<Announcement[]>(announcementKeys.list())?.find((announcement) => announcement.id === id),
  });

export const useAnnouncementReadStatus = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: announcementKeys.readStatus(id),
    queryFn: () => AnnouncementRepository.fetchReadStatus(id),
    enabled,
  });

export const useAnnouncementAudience = (groupIds: string[]) => {
  const { user } = useGrants();
  return useQuery({
    queryKey: announcementKeys.audience(groupIds),
    queryFn: () => AnnouncementRepository.fetchAudienceSize(groupIds, user.id),
    enabled: groupIds.length > 0,
  });
};

// Signed URLs live an hour; refetch before they expire.
const IMAGE_STALE_TIME = 50 * 60 * 1000;

export const useAnnouncementImages = (id: string, enabled = true) =>
  useQuery({
    queryKey: announcementKeys.images(id),
    queryFn: () => AnnouncementRepository.fetchImages(id),
    staleTime: IMAGE_STALE_TIME,
    enabled,
  });

/** First image per announcement id, for the list. */
export const useAnnouncementThumbnails = () =>
  useQuery({
    queryKey: announcementKeys.thumbnails(),
    queryFn: () => AnnouncementRepository.fetchThumbnails(),
    staleTime: IMAGE_STALE_TIME,
  });

const invalidateAll = () => queryClient.invalidateQueries({ queryKey: announcementKeys.all });

export const useCreateAnnouncement = () =>
  useMutation({
    /** The app picks the id, so the images can be uploaded into its folder before it is sent. */
    mutationFn: async ({ files = [], ...draft }: AnnouncementDraft & { files?: Blob[] }) => {
      const id = crypto.randomUUID();
      const paths = await Promise.all(
        files.map(async (file) => AnnouncementRepository.uploadImage(id, await compressImage(file)))
      );
      try {
        return await AnnouncementRepository.create(draft, id, paths);
      } catch (error) {
        await AnnouncementRepository.removeImageFiles(paths);
        throw error;
      }
    },
    onSuccess: invalidateAll,
  });

export const useUpdateAnnouncement = () =>
  useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: Omit<AnnouncementDraft, 'groups'> }) =>
      AnnouncementRepository.update(id, draft),
    onSuccess: invalidateAll,
  });

/** Removes images and adds new ones (into free positions) while editing. */
export const useSaveAnnouncementImages = () =>
  useMutation({
    mutationFn: async ({
      id,
      kept,
      removed,
      added,
    }: {
      id: string;
      kept: AnnouncementImage[];
      removed: AnnouncementImage[];
      added: Blob[];
    }) => {
      await AnnouncementRepository.deleteImages(removed);
      const free = [0, 1, 2, 3].filter((position) => !kept.some((image) => image.position === position));
      const paths = await Promise.all(
        added.map(async (file) => AnnouncementRepository.uploadImage(id, await compressImage(file)))
      );
      await AnnouncementRepository.addImages(
        id,
        paths.map((path, index) => ({ path, position: free[index] }))
      );
    },
    onSuccess: invalidateAll,
  });

export const useDeleteAnnouncement = () =>
  useMutation({
    mutationFn: (id: string) => AnnouncementRepository.remove(id),
    onSuccess: invalidateAll,
  });

/** Marks it read and updates the cached list at once, so the badge drops without a refetch. */
export const useMarkAnnouncementRead = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: (id: string) => AnnouncementRepository.markRead(id),
    onMutate: (id) => {
      const now = new Date().toISOString();
      const mark = (announcement: Announcement) =>
        announcement.id === id && !announcement.read_at
          ? { ...announcement, read_at: now, is_new: false }
          : announcement;
      queryClient.setQueryData<Announcement[]>(announcementKeys.list(), (list) => list?.map(mark));
      queryClient.setQueryData<Announcement | null>(announcementKeys.detail(id), (announcement) =>
        announcement ? mark(announcement) : announcement
      );
    },
  });

export const useAnnouncementReactions = (id: string) =>
  useQuery({
    queryKey: announcementKeys.reactions(id),
    queryFn: () => AnnouncementRepository.fetchReactions(id),
  });

/** Picks, switches or (tapping your own again) removes your reaction. */
export const useReactToAnnouncement = (id: string) => {
  const { user } = useGrants();
  return useMutation({
    mutationFn: ({ emoji, current }: { emoji: string; current: string | null }) =>
      AnnouncementRepository.react(id, user.id, emoji, current),
    onSettled: () => queryClient.invalidateQueries({ queryKey: announcementKeys.reactions(id) }),
  });
};

export type AnnouncementThread = AnnouncementComment & { replies: AnnouncementComment[] };

/** Top-level comments with their replies (one level). */
export const useAnnouncementComments = (id: string) =>
  useQuery({
    queryKey: announcementKeys.comments(id),
    queryFn: async (): Promise<AnnouncementThread[]> => {
      const comments = await AnnouncementRepository.fetchComments(id);
      return comments
        .filter((comment) => !comment.reply_to)
        .map((comment) => ({ ...comment, replies: comments.filter((reply) => reply.reply_to === comment.id) }));
    },
  });

export const useAddAnnouncementComment = (id: string) => {
  const { user } = useGrants();
  return useMutation({
    mutationFn: ({ comment, replyTo }: { comment: string; replyTo: string | null }) =>
      AnnouncementRepository.addComment(id, user.id, comment, replyTo),
    // Also refreshes comment_count in the list and the detail.
    onSuccess: invalidateAll,
  });
};

export const useDeleteAnnouncementComment = () =>
  useMutation({
    mutationFn: (commentId: string) => AnnouncementRepository.removeComment(commentId),
    onSuccess: invalidateAll,
  });
