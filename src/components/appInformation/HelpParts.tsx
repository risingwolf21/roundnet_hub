import { FormSection } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import {
  Bell,
  Check,
  CircleHelp,
  Download,
  LayoutGrid,
  Lightbulb,
  LucideIcon,
  Rocket,
  Users,
  Volleyball,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The topics of the help page in their order, with their icons. The ids are also the keys of their titles. */
export const TOPIC_ICONS = {
  start: Rocket,
  install: Download,
  push: Bell,
  groups: Users,
  events: Volleyball,
  more: LayoutGrid,
  tips: Lightbulb,
  faq: CircleHelp,
};
export type TopicId = keyof typeof TOPIC_ICONS;

/** A card of the help page. The buttons at the top of the page scroll to it by its id. */
export const Topic = ({ id, children }: { id: TopicId; children: React.ReactNode }) => {
  const { t } = useTranslation();
  return (
    <div id={id} className="scroll-mt-20">
      <FormSection icon={TOPIC_ICONS[id]} title={t(`help.topics.${id}`)}>
        {children}
      </FormSection>
    </div>
  );
};

/** A help row: icon chip, short title, explanation. */
export const Tip = ({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) => (
  <div className="flex gap-3">
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
      <Icon className="size-4" />
    </span>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs leading-relaxed text-muted-foreground">{children}</p>
    </div>
  </div>
);

/** Numbered steps; a done step shows a check instead of its number. */
export const Steps = ({
  steps,
  doneLabel,
}: {
  steps: { text: string; title?: string; done?: boolean }[];
  doneLabel?: string;
}) => (
  <ol className="flex flex-col gap-3">
    {steps.map((step, index) => (
      <li key={step.text} className="flex gap-3">
        <span
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
            step.done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
          )}
        >
          {step.done ? <Check className="size-4" aria-label={doneLabel} /> : index + 1}
        </span>
        <div className="min-w-0 flex-1 pt-1">
          {step.title && (
            <p className={cn('text-sm font-medium', step.done && 'text-muted-foreground line-through')}>{step.title}</p>
          )}
          <p className={cn('leading-relaxed', step.title ? 'text-xs text-muted-foreground' : 'text-sm')}>{step.text}</p>
        </div>
      </li>
    ))}
  </ol>
);
