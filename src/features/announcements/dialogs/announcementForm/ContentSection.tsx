import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FieldHint, FormSection } from '@/features/events/dialogs/EventFormParts';
import { Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BODY_MAX, type FormErrors, type FormValues, TITLE_MAX } from './values';

/** Title and text. */
export const ContentSection = ({
  values,
  change,
  errors,
}: {
  values: FormValues;
  change: (changes: Partial<FormValues>) => void;
  errors: FormErrors;
}) => {
  const { t } = useTranslation();
  return (
    <FormSection icon={Type} title={t('announcements.form.content')}>
      <Field className="gap-1.5" data-invalid={errors.title}>
        <FieldLabel htmlFor="announcement-title">{t('announcements.form.titleLabel')}</FieldLabel>
        <Input
          id="announcement-title"
          placeholder={t('announcements.form.titlePlaceholder')}
          aria-invalid={errors.title}
          maxLength={TITLE_MAX}
          value={values.title}
          onChange={(event) => change({ title: event.target.value })}
        />
        {errors.title && <FieldHint error>{t('announcements.form.titleRequired')}</FieldHint>}
      </Field>
      <Field className="gap-1.5" data-invalid={errors.body}>
        <FieldLabel htmlFor="announcement-body">{t('announcements.form.bodyLabel')}</FieldLabel>
        <Textarea
          id="announcement-body"
          placeholder={t('announcements.form.bodyPlaceholder')}
          className="min-h-32"
          aria-invalid={errors.body}
          value={values.body}
          onChange={(event) => change({ body: event.target.value })}
        />
        <FieldHint error={errors.body}>
          {t('announcements.form.bodyHint', { count: values.body.length, max: BODY_MAX })}
        </FieldHint>
      </Field>
    </FormSection>
  );
};
