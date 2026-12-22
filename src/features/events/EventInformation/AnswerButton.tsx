import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { type LucideIcon } from 'lucide-react';

/** One possible answer: a button, or once it is the given answer, a chip in the answer's colour in the same place. */
export const AnswerButton = ({
  icon: Icon,
  label,
  chosenLabel,
  chosenVariant,
  isChosen,
  isSaving,
  disabled,
  onClick,
  className,
}: {
  icon: LucideIcon;
  label: string;
  chosenLabel: string;
  chosenVariant: 'success' | 'error' | 'info';
  isChosen: boolean;
  /** This answer is being saved right now. */
  isSaving: boolean;
  disabled: boolean;
  onClick: () => void;
  className?: string;
}) => {
  if (isChosen) {
    return (
      <Badge variant={chosenVariant} className="h-8 w-auto min-w-0 flex-1 gap-1.5 text-sm [&>svg]:size-4!">
        <Icon aria-hidden="true" />
        <span className="truncate">{chosenLabel}</span>
      </Badge>
    );
  }

  return (
    <Button onClick={onClick} variant="outline" className={className} disabled={disabled}>
      {isSaving ? <Spinner /> : <Icon className="size-4" />}
      {label}
    </Button>
  );
};
