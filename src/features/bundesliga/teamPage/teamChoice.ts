// The team the user picked on the Bundesliga page, remembered on this device.
const CHOICE_KEY = 'bundesliga-team-v1';

export type TeamChoice = { leagueId: number; teamId: string };

export const readChoice = (): TeamChoice | null => {
  try {
    const stored = localStorage.getItem(CHOICE_KEY);
    return stored ? (JSON.parse(stored) as TeamChoice) : null;
  } catch {
    return null;
  }
};

export const writeChoice = (choice: TeamChoice | null) => {
  try {
    if (choice) localStorage.setItem(CHOICE_KEY, JSON.stringify(choice));
    else localStorage.removeItem(CHOICE_KEY);
  } catch {
    // storage blocked: the choice lasts for this visit
  }
};
