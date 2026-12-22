import { FormArrow, TierBadge } from '@/features/games/RankingParts';
import { usePlayerRankingEntry, useRankedMatches } from '@/tanstack/games';
import { useTranslation } from 'react-i18next';
import { StatTile } from './ProfileParts';

type RankingEntry = NonNullable<ReturnType<typeof usePlayerRankingEntry>['data']>;

/** Shown until the setting is loaded. */
const USUAL_RANKED_MATCHES = 5;

/** The rank and tier of a player, or what is missing for a rank. */
export const RankingTiles = ({ entry }: { entry: RankingEntry }) => {
  const { t } = useTranslation();
  if (!entry.ranked) return <ProvisionalTile entry={entry} />;
  return (
    <>
      <StatTile
        label={t(entry.category === 'women' ? 'profile.dialog.rankingWomen' : 'profile.dialog.rankingOpen')}
        value={t('profile.dialog.rankOf', { position: entry.position, count: entry.ranked_count })}
        extra={<FormArrow value={entry.form} />}
      />
      {!!entry.tier && (
        <StatTile label={t('profile.dialog.tier')} value={<TierBadge tier={entry.tier} className="text-sm" />} />
      )}
    </>
  );
};

/** Not ranked: too few matches, or none for a long time. */
const ProvisionalTile = ({ entry }: { entry: RankingEntry }) => {
  const { t } = useTranslation();
  const { data: neededMatches = USUAL_RANKED_MATCHES } = useRankedMatches();
  const missing = neededMatches - entry.matches_played;
  return (
    <StatTile
      label={
        missing > 0 ? t('profile.dialog.provisionalMatches', { count: missing }) : t('profile.dialog.provisionalRecent')
      }
      value={t('profile.dialog.provisional')}
    />
  );
};
