import { HistoryStats, pairKey } from './rounds';
import { GenderMode, Level, Match, Team } from './types';

/**
 * What makes a match worse, in points. One point is one rating point of difference between the teams, so e.g.
 * playing with the same partner again is as bad as a difference of 250.
 */
const COSTS = {
  /** Per rating point between the strongest and weakest player, when similar players should meet. */
  ratingSpread: 0.5,
  /** Per earlier time two of the four met at a net, whether as partners or opponents. */
  sameNet: 100,
  /** On top per earlier round with the same partner. */
  samePartner: 250,
  /** On top when that was in the round before. */
  samePartnerAsLastRound: 250,
  /** For each team (and match) that breaks the women / men rule. */
  genderRule: 400,
};

type CostRules = {
  level: Level;
  genderMode: GenderMode;
  stats: HistoryStats;
  rating: (id: string) => number;
  isWoman: (id: string) => boolean;
};

/** How bad a match would be: uneven, the same people at a net again, or against the women / men rule. */
export const matchCost = ([teamA, teamB]: Match, rules: CostRules) => {
  const { level, genderMode, stats, rating, isWoman } = rules;
  const averageRating = (team: Team) => (rating(team[0]) + rating(team[1])) / 2;
  const countWomen = (team: Team) => team.filter(isWoman).length;

  let cost = Math.abs(averageRating(teamA) - averageRating(teamB)) + teamCost(teamA, rules) + teamCost(teamB, rules);
  if (level === 'homogeneous') {
    const ratings = [...teamA, ...teamB].map(rating);
    cost += (Math.max(...ratings) - Math.min(...ratings)) * COSTS.ratingSpread;
  }
  if (genderMode === 'separate' && countWomen(teamA) !== countWomen(teamB)) cost += COSTS.genderRule;
  cost += countEarlierMeetings([...teamA, ...teamB], stats) * COSTS.sameNet;
  return cost;
};

/** How often each two of these players already met at a net today, added up. */
const countEarlierMeetings = (playerIds: string[], { partners, opponents }: HistoryStats) => {
  let meetings = 0;
  playerIds.forEach((id, index) => {
    for (const otherId of playerIds.slice(index + 1)) {
      const key = pairKey(id, otherId);
      meetings += (partners.get(key) ?? 0) + (opponents.get(key) ?? 0);
    }
  });
  return meetings;
};

const teamCost = (team: Team, { genderMode, stats, isWoman }: CostRules) => {
  const key = pairKey(...team);
  const isMixed = team.filter(isWoman).length === 1;

  let cost = (stats.partners.get(key) ?? 0) * COSTS.samePartner;
  if (stats.lastPartners.has(key)) cost += COSTS.samePartnerAsLastRound;
  if (genderMode === 'mixed' && !isMixed) cost += COSTS.genderRule;
  if (genderMode === 'separate' && isMixed) cost += COSTS.genderRule;
  return cost;
};
