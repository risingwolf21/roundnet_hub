/** Users of the app have a `name`; guests are only a player with a `display_name`. */
export type SelectablePlayer = PlayerWithSimpleUser | Player;

export const nameOf = (player: SelectablePlayer) => ('name' in player ? player.name : player.display_name);

export const avatarUrlOf = (player: SelectablePlayer) =>
  'avatarUrl' in player ? (player.avatarUrl ?? player.rg_avatar_url ?? undefined) : undefined;

export const isGuest = (player: SelectablePlayer) => player.linked_user_id === null;
