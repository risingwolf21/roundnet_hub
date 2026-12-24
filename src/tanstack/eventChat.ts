import { useGrants } from '@/features/auth/GrantsContext';
import { queryClient } from '@/lib/queryClient';
import { EventChatRepository } from '@/repository/EventChatRepository';
import { useMutation, useQuery } from '@tanstack/react-query';
import { eventKeys } from './events';

// Signed URLs live an hour; refetch before they expire.
const PHOTO_STALE_TIME = 50 * 60 * 1000;

/** The photos of one message. Not under the event's keys, so a new message does not load all photos again. */
export const useCommentPhotos = (paths: string[]) =>
  useQuery({
    queryKey: ['event-comment-photos', paths],
    queryFn: () => EventChatRepository.fetchPhotos(paths),
    staleTime: PHOTO_STALE_TIME,
  });

/** Picks, switches or (picking your own again) removes your reaction to a message. */
export const useReactToComment = (eventId: string) => {
  const { user } = useGrants();
  return useMutation({
    mutationFn: ({ commentId, emoji, current }: { commentId: string; emoji: string; current: string | null }) =>
      EventChatRepository.react(commentId, user.id, emoji, current),
    onSettled: () => queryClient.invalidateQueries({ queryKey: eventKeys.eventComments(eventId) }),
  });
};
