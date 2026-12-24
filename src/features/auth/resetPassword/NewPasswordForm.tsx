import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { MIN_PASSWORD_LENGTH } from '@/lib/password';
import { supabase } from '@/lib/supabase';
import { captureException } from '@sentry/react';
import { Eye, EyeOff } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

export const NewPasswordForm = ({ onDone }: { onDone: () => void }) => {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const password = form.get('password')?.toString() ?? '';
    const repeat = form.get('repeat')?.toString() ?? '';

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('auth.reset.passwordTooShort'));
      return;
    }
    if (password !== repeat) {
      setError(t('profile.password.mismatch'));
      return;
    }

    setLoading(true);
    const { error: saveError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (saveError) {
      captureException(saveError);
      setError(saveError.message);
      return;
    }
    onDone();
  };

  return (
    <form onSubmit={save}>
      <div className="flex flex-col gap-6">
        <div className="grid gap-2">
          <Label htmlFor="password">{t('profile.password.newPassword')}</Label>
          <div className="relative">
            <Input id="password" name="password" type={show ? 'text' : 'password'} required className="pr-9" />
            <Button
              variant="ghost"
              size="icon"
              type="button"
              onClick={() => setShow((isShown) => !isShown)}
              className="text-muted-foreground absolute inset-y-0 right-0 rounded-l-none hover:bg-transparent"
            >
              {show ? <EyeOff /> : <Eye />}
            </Button>
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="repeat">{t('auth.repeatPassword')}</Label>
          <Input id="repeat" name="repeat" type={show ? 'text' : 'password'} required />
        </div>
        {error && <p className="text-sm text-red-500">{error}</p>}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Spinner />}
          {t('auth.reset.save')}
        </Button>
      </div>
    </form>
  );
};
