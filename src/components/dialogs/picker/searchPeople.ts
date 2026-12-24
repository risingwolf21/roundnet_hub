export type Guest = { id: string; name: string };

export const userName = (user: Pick<User, 'displayName' | 'name'>) => user.displayName || user.name || '?';

/** Users whose shown or full name matches the search, sorted and grouped by first letter ("#" for no letter). */
export function usersByLetter(users: User[], search: string, language?: string): [string, User[]][] {
  const query = search.trim().toLowerCase();
  const matching = users
    .filter((user) => userName(user).toLowerCase().includes(query) || user.name?.toLowerCase().includes(query))
    .sort((a, b) => userName(a).localeCompare(userName(b), language));

  const byLetter = new Map<string, User[]>();
  for (const user of matching) {
    const first = userName(user).charAt(0).toLocaleUpperCase(language);
    const letter = /\p{L}/u.test(first) ? first : '#';
    byLetter.set(letter, [...(byLetter.get(letter) ?? []), user]);
  }
  return [...byLetter.entries()];
}

export const matchingGuests = (guests: Guest[], search: string, language?: string) =>
  guests
    .filter((guest) => guest.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, language));
