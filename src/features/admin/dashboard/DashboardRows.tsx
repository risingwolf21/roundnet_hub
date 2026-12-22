import { Badge } from '@/components/ui/badge';
import { ChevronRight } from 'lucide-react';
import type { ElementType } from 'react';

/** Something that waits for the admin, with how many there are. */
export const AttentionRow = ({
  icon: Icon,
  title,
  description,
  count,
  onClick,
}: {
  icon: ElementType;
  title: string;
  description: string;
  count: number;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted"
  >
    <Icon className="size-5 shrink-0 text-warning" />
    <div className="min-w-0 flex-1">
      <div className="text-sm font-medium">{title}</div>
      <div className="text-xs text-muted-foreground">{description}</div>
    </div>
    <Badge variant="error" className="min-w-5 px-1.5">
      {count}
    </Badge>
    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
  </button>
);

/** Opens one admin tool; the badge counts its open work. */
export const ToolRow = ({
  icon: Icon,
  title,
  description,
  badge,
  onClick,
}: {
  icon: ElementType;
  title: string;
  description: string;
  badge?: number;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted"
  >
    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
      <Icon className="size-4" />
    </div>
    <div className="min-w-0 flex-1">
      <div className="text-sm font-medium">{title}</div>
      <div className="truncate text-xs text-muted-foreground">{description}</div>
    </div>
    {!!badge && (
      <Badge variant="error" className="min-w-5 px-1.5">
        {badge}
      </Badge>
    )}
    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
  </button>
);
