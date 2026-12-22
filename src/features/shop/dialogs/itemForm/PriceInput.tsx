import { Input } from '@/components/ui/input';
import { ComponentProps } from 'react';

/** A text input for an amount like "35,00", with a € sign at the end. */
export const PriceInput = ({
  onChange,
  ...props
}: Omit<ComponentProps<typeof Input>, 'onChange'> & { onChange: (price: string) => void }) => (
  <div className="relative">
    <Input inputMode="decimal" className="pr-8" onChange={(event) => onChange(event.target.value)} {...props} />
    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
      €
    </span>
  </div>
);
