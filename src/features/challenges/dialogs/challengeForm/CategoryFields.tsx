import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Plus, Trash } from 'lucide-react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

/** The categories people choose from when they enter points: rename, remove and add. */
export const CategoryFields = ({
  categories,
  onChange,
}: {
  categories: string[];
  onChange: (categories: string[]) => void;
}) => {
  const { t } = useTranslation();

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('new-category')?.toString();
    if (!name) return;
    event.currentTarget.reset();
    onChange([...categories, name]);
  };

  return (
    <>
      <div className="text-sm font-semibold">{t('challenge.dialog.categories')}</div>
      {categories.map((category, index) => (
        // The name can't be the key: it changes while typing, and the field would lose the focus.
        // eslint-disable-next-line @eslint-react/no-array-index-key
        <InputGroup key={index}>
          <InputGroupInput
            type="text"
            value={category}
            onChange={(event) => onChange(categories.with(index, event.target.value))}
          />
          <InputGroupAddon align="inline-end">
            <Button variant="ghost" size="icon-lg" onClick={() => onChange(categories.toSpliced(index, 1))}>
              <Trash />
            </Button>
          </InputGroupAddon>
        </InputGroup>
      ))}
      <form onSubmit={add}>
        <Field orientation="horizontal">
          <Input
            id="new-categoroy"
            name="new-category"
            type="text"
            placeholder={t('challenge.dialog.newCategoryPlaceholder')}
          />
          <Button type="submit">
            <Plus />
          </Button>
        </Field>
      </form>
    </>
  );
};
