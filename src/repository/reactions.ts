/** The six reactions of announcements and the event chat, in picker order (the database allows only these). */
export const REACTIONS = ['👍', '❤️', '😂', '😮', '💪', '🎉'] as const;

/** Who reacted with what; one per person. */
export type Reaction = { user_id: string; display_name: string; avatar_url: string | null; emoji: string };

/** A reaction as the database returns it, with the person embedded. */
export type ReactionRow = {
  emoji: string;
  user: { id: string; displayName: string; name: string; avatarUrl: string | null };
};

export const toReaction = ({ emoji, user }: ReactionRow): Reaction => ({
  user_id: user.id,
  display_name: user.displayName || user.name,
  avatar_url: user.avatarUrl,
  emoji,
});
