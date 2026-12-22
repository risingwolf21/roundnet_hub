import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Up, down or flat: the only thing players see of the hidden Hub index moving. */
const DIRECTIONS = {
  up: {
    Icon: ArrowUp,
    className: 'text-success',
    formLabel: 'games.ranking.formUp',
    gameLabel: 'games.ranking.gameUp',
  },
  down: {
    Icon: ArrowDown,
    className: 'text-error',
    formLabel: 'games.ranking.formDown',
    gameLabel: 'games.ranking.gameDown',
  },
  flat: {
    Icon: Minus,
    className: 'text-muted-foreground',
    formLabel: 'games.ranking.formFlat',
    gameLabel: 'games.ranking.gameFlat',
  },
};

const directionOf = (value: number) => {
  if (value > 0) return DIRECTIONS.up;
  if (value < 0) return DIRECTIONS.down;
  return DIRECTIONS.flat;
};

/** Form over the last 30 days. */
export const FormArrow = ({ value, className }: { value: number | null | undefined; className?: string }) => {
  const direction = directionOf(value ?? 0);
  return <DirectionArrow direction={direction} label={direction.formLabel} className={className} />;
};

/** Effect of one game on the player's Hub index. */
export const GameArrow = ({ value, className }: { value: number | null | undefined; className?: string }) => {
  if (value == null) return null;
  const direction = directionOf(value);
  return <DirectionArrow direction={direction} label={direction.gameLabel} className={className} />;
};

const DirectionArrow = ({
  direction,
  label,
  className,
}: {
  direction: (typeof DIRECTIONS)[keyof typeof DIRECTIONS];
  label: string;
  className?: string;
}) => {
  const { t } = useTranslation();
  return (
    <span
      role="img"
      aria-label={t(label)}
      title={t(label)}
      className={cn('inline-flex shrink-0 items-center', direction.className, className)}
    >
      <direction.Icon className="size-4" />
    </span>
  );
};

/** Bronze (1) to Diamond (5); only exists once a category has 10 ranked players. */
export const TierBadge = ({ tier, className }: { tier: number | null | undefined; className?: string }) => {
  const { t } = useTranslation();
  if (!tier) return null;
  return (
    <Badge variant={tier >= 4 ? 'info' : 'secondary'} className={cn('shrink-0', className)}>
      {t(`games.ranking.tier${tier}`)}
    </Badge>
  );
};

export type RankingCategory = 'open' | 'women';
