import { ReactionBar } from '@/components/reactions/ReactionBar';
import { useAnnouncementReactions, useReactToAnnouncement } from '@/tanstack/announcements';

export const AnnouncementReactions = ({ id }: { id: string }) => {
  const { data: reactions = [] } = useAnnouncementReactions(id);
  const react = useReactToAnnouncement(id);
  return (
    <ReactionBar
      reactions={reactions}
      onReact={(emoji, current) => react.mutate({ emoji, current })}
      pending={react.isPending}
    />
  );
};
