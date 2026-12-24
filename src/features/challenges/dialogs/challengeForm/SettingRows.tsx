import { Button } from '@/components/ui/button';
import { Field, FieldContent, FieldLabel } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { Minus, Plus, Trash } from 'lucide-react';

/** A number with minus and plus. Below 0 the limit is removed (null = no limit). */
export const LimitRow = ({
  title,
  value,
  onChange,
}: {
  title: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) => (
  <div className="flex flex-row w-full justify-between items-center">
    <div>
      <div className="text-base font-medium">{title}</div>
    </div>
    <div className="flex flex-row items-center gap-2">
      {value !== null && (
        <>
          <Button variant="outline" size="icon" onClick={() => onChange(value > 0 ? value - 1 : null)}>
            {value === 0 ? <Trash className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
          </Button>
          <span className="text-xl font-semibold w-8 text-center">{value}</span>
        </>
      )}
      <Button variant="outline" size="icon" onClick={() => onChange((value ?? 0) + 1)}>
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  </div>
);

export const SwitchRow = ({
  id,
  title,
  checked,
  onChange,
}: {
  id: string;
  title: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <Field orientation="horizontal">
    <FieldContent>
      <FieldLabel htmlFor={id} className="text-base">
        {title}
      </FieldLabel>
    </FieldContent>
    <Switch id={id} checked={checked} onCheckedChange={onChange} />
  </Field>
);
