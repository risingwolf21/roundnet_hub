import { supabase } from '@/lib/supabase';
import { useState } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BRANDING, TENANT_LOGO } from '@/utils';
import { Separator } from '@base-ui/react';
import { InfoIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { signUpAccount, signUpProblem, type SignUpValues } from './signUp/signUpAccount';
import { SignUpFields } from './signUp/SignUpFields';

const EMPTY_FORM: SignUpValues = {
  email: '',
  password: '',
  repeatPassword: '',
  name: '',
  surname: '',
  rgId: '',
  startLevel: null,
};

const SignUpForm = () => {
  const [values, setValues] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const { t } = useTranslation();
  const navigate = useNavigate();

  const signUp = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setAlreadyRegistered(false);

    const problem = signUpProblem(values);
    if (problem) {
      setError(t(problem));
      return;
    }

    setIsLoading(true);
    const result = await signUpAccount(values);
    setIsLoading(false);

    if (result.outcome === 'alreadyRegistered') {
      setAlreadyRegistered(true);
    } else if (result.outcome === 'failed') {
      setError(t('auth.signup.failed', { message: result.message }));
    } else if (result.session) {
      await supabase.auth.setSession(result.session);
      navigate('/help');
    } else {
      navigate('/auth/login');
    }
  };

  return (
    <Card className="z-1 w-full border-none shadow-md sm:max-w-lg">
      <CardHeader className="gap-6">
        <div className={'flex justify-center gap-2.5'}>
          <img src={TENANT_LOGO} className="max-w-32 max-h-32 object-cover" />
        </div>
        <div>
          <CardTitle className="text-2xl">
            {t('auth.signup.titleAt')} <strong>{BRANDING.title}</strong>
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={signUp}>
          <div className="flex flex-col gap-6">
            <SignUpFields
              values={values}
              onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            />
            {alreadyRegistered && <AlreadyRegisteredAlert />}
            {error && <p className="text-sm text-red-500">{error}</p>}
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? t('auth.signup.submitting') : t('auth.signup.submit')}
            </Button>
          </div>
          <div className="mt-4 text-center text-sm">
            <a href="#" className="underline underline-offset-4" onClick={() => navigate('/auth/login')}>
              {t('auth.haveAccount')}
            </a>
          </div>
        </form>
        <Separator className={'my-4'} />
        <div className="flex justify-center">{t('auth.version', { version: APP_VERSION })}</div>
      </CardContent>
    </Card>
  );
};
export default SignUpForm;

const AlreadyRegisteredAlert = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Alert variant="warning">
      <InfoIcon />
      <AlertTitle>{t('auth.signup.alreadyRegistered')}</AlertTitle>
      <AlertDescription>
        <p>{t('auth.signup.alreadyRegisteredDescription')}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={() => navigate('/auth/login')}>
            {t('auth.signup.toLogin')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => navigate('/auth/forgot-password')}>
            {t('auth.signup.toResetPassword')}
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
};
