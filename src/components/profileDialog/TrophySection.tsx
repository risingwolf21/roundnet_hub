import { ListSectionHeader } from '@/components/list/ListParts';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { useUserTrophies } from '@/tanstack/challenge';
import { Medal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SectionError } from './ProfileParts';

const MEDAL_COLORS: Record<number, string> = { 1: 'text-yellow-500', 2: 'text-slate-400', 3: 'text-amber-700' };

/** The places of the player in ended challenges. */
export const TrophySection = ({ trophies }: { trophies: ReturnType<typeof useUserTrophies> }) => {
  const { t } = useTranslation();
  const { data = [], isLoading, isError } = trophies;

  if (isLoading) return <Skeleton className="h-16 w-full rounded-xl" />;
  if (isError) return <SectionError label={t('navigation.challenges')} />;
  if (data.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <ListSectionHeader title={t('navigation.challenges')} count={data.length} />
      {data.map((trophy) => {
        const medalColor = MEDAL_COLORS[trophy.rank];
        return (
          <Item key={trophy.challenge_id} variant="outline">
            <ItemMedia>
              <Medal className={cn('size-6', medalColor ?? 'text-muted-foreground')} />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{trophy.challenge_name}</ItemTitle>
              {medalColor && <ItemDescription>{t(`profile.dialog.place${trophy.rank}`)}</ItemDescription>}
            </ItemContent>
            <ItemActions>
              <span className="text-sm font-medium">{t('profile.dialog.points', { score: trophy.score })}</span>
            </ItemActions>
          </Item>
        );
      })}
    </section>
  );
};
