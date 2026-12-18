import { ReactNode } from 'react';

import { useGrants } from '@/features/auth/GrantsContext';
import { Permission } from '@/generated/supabase-types';
import { useAppConfig } from '@/tanstack/appConfig';

/** Always see the ranking (page, ranks, form arrows): game admins and people who build constellations. */
export const RANKING_PERMS: Permission[] = ['games.admin', 'constellations.use', 'event.create.constellations'];

/** Same rule as games.can_see_ranking(): everyone when the tenant's app_config `ranking_public` is 'true', else RANKING_PERMS. */
export const useCanSeeRanking = () => {
  const { hasPerm } = useGrants();
  const { data: config } = useAppConfig();
  return config?.ranking_public === 'true' || hasPerm(RANKING_PERMS, 'any');
};

export const RankingGate = ({ fallback, children }: { fallback: ReactNode; children: ReactNode }) =>
  useCanSeeRanking() ? children : fallback;
