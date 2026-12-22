import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Up, down or flat: the only thing players see of the hidden Hub index moving. */
const DirectionArrow = ({
  value,
  label,
  className,
}: {
  value: number | null | undefined;
  label: string;
  className?: string;
}) => {
  const direction = Math.sign(value ?? 0);
  const Icon = direction > 0 ? ArrowUp : direction < 0 ? ArrowDown : Minus;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center',
        direction > 0 ? 'text-success' : direction < 0 ? 'text-error' : 'text-muted-foreground',
        className
      )}
    >
      <Icon className="size-4" />
    </span>
  );
};

/** Form over the last 30 days. */
export const FormArrow = ({ value, className }: { value: number | null | undefined; className?: string }) => {
  const { t } = useTranslation();
  const direction = Math.sign(value ?? 0);
  const label = t(
    direction > 0 ? 'games.ranking.formUp' : direction < 0 ? 'games.ranking.formDown' : 'games.ranking.formFlat'
  );
  return <DirectionArrow value={direction} label={label} className={className} />;
};

/** Effect of one game on the player's Hub index. */
export const GameArrow = ({ value, className }: { value: number | null | undefined; className?: string }) => {
  const { t } = useTranslation();
  if (value == null) return null;
  const label = t(value > 0 ? 'games.ranking.gameUp' : value < 0 ? 'games.ranking.gameDown' : 'games.ranking.gameFlat');
  return <DirectionArrow value={value} label={label} className={className} />;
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
