import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { FieldHint } from '@/features/events/dialogs/EventFormParts';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { readPendingName } from './pendingName';

/** For people without an account: a name is enough to start. The login leads back to the invite. */
export const GuestForm = ({
  token,
  busy,
  onStart,
}: {
  token: string;
  busy: boolean;
  onStart: (name: string) => void;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [name, setName] = useState(() => readPendingName(token) ?? '');
  const [submitted, setSubmitted] = useState(false);
  const nameMissing = submitted && !name.trim();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (name.trim()) onStart(name.trim());
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="trial-name">{t('trials.invite.nameLabel')}</Label>
        <Input
          id="trial-name"
          autoComplete="given-name"
          value={name}
          maxLength={60}
          aria-invalid={nameMissing}
          onChange={(event) => setName(event.target.value)}
        />
        <FieldHint error={nameMissing}>
          {nameMissing ? t('trials.invite.nameRequired') : t('trials.invite.nameHint')}
        </FieldHint>
      </div>
      <Button type="submit" className="h-11 w-full" disabled={busy}>
        {busy && <Spinner />}
        {t('trials.invite.start')}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{t('trials.invite.noAccountNeeded')}</p>
      <p className="text-center text-sm">
        {t('trials.invite.haveAccount')}{' '}
        <a
          href="/auth/login"
          className="underline underline-offset-4"
          onClick={(event) => {
            event.preventDefault();
            navigate('/auth/login', { state: { path: `/probe/${token}` } });
          }}
        >
          {t('trials.invite.login')}
        </a>
      </p>
    </form>
  );
};
