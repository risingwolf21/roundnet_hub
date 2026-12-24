import type { Feature } from '@/generated/supabase-types';
import { Has } from '@/hooks/useGrants';
import { CalendarDays, Euro, Medal, Receipt, ShoppingBag, Swords, Target, Trophy, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useCanSeeRanking } from '../games/rankingAccess';
import { SectionHeader } from './SectionParts';

type Tile = { path: string; label: string; icon: ReactNode; feature?: Feature };

/**
 * Tiles to the app's pages; each only for people who have its feature.
 * The icons are the same as in components/layout/navigation.tsx.
 */
export const ExploreSection = () => {
  const { t } = useTranslation();
  const canSeeRanking = useCanSeeRanking();

  const ranking: Tile = {
    path: '/matches/leaderboard',
    label: t('navigation.leaderboard'),
    icon: <Medal />,
    feature: 'games',
  };
  const tiles: Tile[] = [
    { path: '/training/list', label: t('navigation.training'), icon: <CalendarDays />, feature: 'events' },
    { path: '/groups/list', label: t('navigation.groups'), icon: <Users /> },
    { path: '/matches/list', label: t('navigation.matches'), icon: <Swords />, feature: 'games' },
    ...(canSeeRanking ? [ranking] : []),
    { path: '/challenges/list', label: t('navigation.challenges'), icon: <Target />, feature: 'challenges' },
    { path: '/drinks/payments', label: t('browse.payment'), icon: <Euro />, feature: 'drinks' },
    { path: '/costs', label: t('navigation.costs'), icon: <Receipt />, feature: 'costs' },
    { path: '/bundesliga', label: t('navigation.bundesliga'), icon: <Trophy />, feature: 'bundesliga' },
    { path: '/shop', label: t('navigation.shop'), icon: <ShoppingBag />, feature: 'shop' },
  ];

  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={t('home.explore')} />
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((tile) => (
          <Has key={tile.path} feat={tile.feature}>
            <TileButton tile={tile} />
          </Has>
        ))}
      </div>
    </section>
  );
};

const TileButton = ({ tile }: { tile: Tile }) => {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate(tile.path)}
      className="flex items-center gap-3 rounded-xl border bg-card p-3 text-left text-sm font-medium"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&>svg]:size-5">
        {tile.icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{tile.label}</span>
    </button>
  );
};
