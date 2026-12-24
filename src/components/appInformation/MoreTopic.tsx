import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { useGrants } from '@/features/auth/GrantsContext';
import { useCanSeeRanking } from '@/features/games/rankingAccess';
import { Feature, Permission } from '@/generated/supabase-types';
import { ChevronRight, ClipboardList, KeyRound, LucideIcon, Medal, Receipt, Swords, Trophy, Wine } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Topic } from './HelpParts';

type Area = {
  key: string;
  title: string;
  path: string;
  icon: LucideIcon;
  /** What is needed to open it; `ranking` stands for the setting of who may see the ranking. */
  feat?: Feature;
  perm?: Permission;
  ranking?: boolean;
};

/** Other areas of the app, gated like their sidebar entries. */
const AREAS: Area[] = [
  { key: 'matches', title: 'navigation.matches', path: '/matches/list', icon: Trophy, feat: 'games' },
  {
    key: 'leaderboard',
    title: 'navigation.leaderboard',
    path: '/matches/leaderboard',
    icon: Medal,
    feat: 'games',
    ranking: true,
  },
  { key: 'challenges', title: 'navigation.challenges', path: '/challenges/list', icon: Swords, feat: 'challenges' },
  {
    key: 'drinks',
    title: 'navigation.drinks',
    path: '/drinks/list',
    icon: Wine,
    feat: 'drinks',
    perm: 'drinks.select',
  },
  { key: 'keys', title: 'browse.keys', path: '/keys', icon: KeyRound, feat: 'items' },
  { key: 'costs', title: 'navigation.costs', path: '/costs', icon: Receipt, feat: 'costs' },
  { key: 'bundesliga', title: 'navigation.bundesliga', path: '/bundesliga', icon: ClipboardList, feat: 'bundesliga' },
];

/** Which of the other areas the user can open. */
export const useOtherAreas = () => {
  const { hasFeat, hasPerm } = useGrants();
  const canSeeRanking = useCanSeeRanking();
  return AREAS.filter(
    (area) =>
      (!area.feat || hasFeat(area.feat)) && (!area.perm || hasPerm(area.perm)) && (!area.ranking || canSeeRanking)
  );
};

/** Short descriptions of the other areas of the app; a tap opens them. */
export const MoreTopic = ({ areas }: { areas: Area[] }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Topic id="more">
      <div className="-mx-2 flex flex-col">
        {areas.map(({ key, title: label, path, icon: Icon }) => (
          <Item
            key={key}
            size="sm"
            className="cursor-pointer text-left hover:bg-muted"
            render={<button type="button" onClick={() => navigate(path)} />}
          >
            <ItemMedia variant="icon">
              <Icon />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{t(label)}</ItemTitle>
              <ItemDescription>{t(`help.more.${key}`)}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <ChevronRight className="size-4 text-muted-foreground" />
            </ItemActions>
          </Item>
        ))}
      </div>
    </Topic>
  );
};
