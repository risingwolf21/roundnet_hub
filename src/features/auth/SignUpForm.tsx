import { supabase } from '@/lib/supabase';
import { useState } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { START_LEVELS } from '@/features/games/startLevels';
import { BRANDING, TENANT_LOGO } from '@/utils';
import { Separator } from '@base-ui/react';
import { captureException } from '@sentry/react';
import i18n from 'i18next';
import { EyeIcon, EyeOffIcon, InfoIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';


const SignUpForm = () => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repeatPassword, setRepeatPassword] = useState('')
  const [name, setName] = useState('')
  const [surname, setSurname] = useState('')
  const [rgId, setRgId] = useState('')
  const [startLevel, setStartLevel] = useState('none')
  const [error, setError] = useState<string | null>(null)
  const [alreadyRegistered, setAlreadyRegistered] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [hidePassword, setHidePassword] = useState(true)

  const { t } = useTranslation();
  const navigate = useNavigate();
  const startLevels = [
    { label: t('games.startLevel.none'), value: 'none' },
    ...START_LEVELS.map((level) => ({ label: t(`games.startLevel.${level}`), value: level })),
  ];

  const signUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAlreadyRegistered(false);

    if (password !== repeatPassword) {
      setError(t('profile.password.mismatch'));
      return;
    }
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      setError(t('auth.signup.invalidEmail'));
      return;
    }

    if (!password || password.length < 6) {
      setError(t('auth.signup.passwordTooShort'));
      return;
    }

    if (!name || name.length < 1) {
      setError(t('auth.signup.nameRequired'));
      return;
    }

    if (!surname || surname.length < 1) {
      setError(t('auth.signup.surnameRequired'));
      return;
    }

    const normalizedRgId = rgId.trim().toUpperCase();
    if (normalizedRgId !== '' && !/^[A-Z]{3}[0-9]+$/.test(normalizedRgId)) {
      setError(t('profile.playerzone.invalidRgId'));
      return;
    }

    setIsLoading(true);

    const { error, data } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name: name + ' ' + surname,
          displayName: name,
          email,
          role: 'user',
          language: i18n.resolvedLanguage,
          ...(normalizedRgId && { rg_id: normalizedRgId }),
          // Only counts without an RG index: the Hub index starts from this RG division.
          ...(!normalizedRgId && startLevel !== 'none' && { start_level: startLevel }),
        },
      },
    });
    // With e-mail confirmation on, Supabase answers an existing address with a user without
    // identities instead of an error (so addresses can't be probed); nothing is created then.
    if (error?.code === 'user_already_exists' || (!error && data.user && data.user.identities?.length === 0)) {
      setAlreadyRegistered(true);
      setIsLoading(false);
      return;
    }
    if (error || !data || !data.user) {
      captureException(new Error('Could not sign up user.'), (scope) => {
        scope.clear();
        scope.setTag('error_code', error?.code ?? 'no_user');
        scope.setExtra('displayName', name);
        scope.setExtra('email', email);
        scope.setExtra('error', error && { code: error.code, status: error.status, message: error.message });
        return scope;
      });
      setError(t('auth.signup.failed', { message: error?.message }));
      setIsLoading(false);
      return;
    }
    setIsLoading(false);
    if (data.session) {
      await supabase.auth.setSession(data.session);
      navigate('/help');
    } else {
      navigate('/auth/login');
    }
  };


  return <Card className='z-1 w-full border-none shadow-md sm:max-w-lg'>
    <CardHeader className='gap-6'>
      <div className={'flex justify-center gap-2.5'}>
        <img src={TENANT_LOGO} className='max-w-32 max-h-32 object-cover' />
      </div>
      <div>
        <CardTitle className="text-2xl">
          {t('auth.signup.titleAt')} {' '} <strong>{BRANDING.title}</strong>
        </CardTitle>
      </div>
    </CardHeader>
    <CardContent>
      <form onSubmit={signUp}>
        <div className="flex flex-col gap-6">
          <div className="grid gap-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input
              id="email"
              type="email"
              placeholder="m@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <div className="flex items-center">
              <Label htmlFor="repeat-password">{t('profile.account.firstName')}</Label>
            </div>
            <Input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <div className="flex items-center">
              <Label htmlFor="repeat-password">{t('profile.account.lastName')}</Label>
            </div>
            <Input
              id="surname"
              required
              value={surname}
              onChange={(e) => setSurname(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="rgId">{t('auth.signup.rgIdLabel')}</Label>
            <Input
              id="rgId"
              autoCapitalize="characters"
              autoComplete="off"
              placeholder={t('profile.playerzone.rgIdPlaceholder')}
              value={rgId}
              onChange={(e) => setRgId(e.target.value)}
              aria-describedby="rgId-hint"
            />
            <p id="rgId-hint" className="text-xs text-muted-foreground">{t('auth.signup.rgIdHint')}</p>
          </div>
          {rgId.trim() === '' && (
            <div className="grid gap-2">
              <Label htmlFor="startLevel">{t('auth.signup.startLevelLabel')}</Label>
              <Select items={startLevels} value={startLevel} onValueChange={(value) => value && setStartLevel(value)}>
                <SelectTrigger id="startLevel" className="w-full" aria-describedby="startLevel-hint">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {startLevels.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <p id="startLevel-hint" className="text-xs text-muted-foreground">{t('auth.signup.startLevelHint')}</p>
            </div>
          )}
          <div className="grid gap-2">
            <div className="flex items-center">
              <Label htmlFor="password">{t('auth.password')}</Label>
            </div>
            <InputGroup>
              <InputGroupInput
                type={hidePassword ? 'password' : 'text'}
                id="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <InputGroupAddon align="inline-end">
                <Button variant="ghost" size="icon" onClick={() => setHidePassword(!hidePassword)}>
                  {hidePassword ? <EyeOffIcon /> : <EyeIcon />}
                </Button>
              </InputGroupAddon>
            </InputGroup>
          </div>
          <div className="grid gap-2">
            <div className="flex items-center">
              <Label htmlFor="repeat-password">{t('auth.repeatPassword')}</Label>
            </div>
            <InputGroup>
              <InputGroupInput
                type={hidePassword ? 'password' : 'text'}
                id="repeat-password"
                required
                value={repeatPassword}
                onChange={(e) => setRepeatPassword(e.target.value)}
              />
              <InputGroupAddon align="inline-end">
                <Button variant="ghost" size="icon" onClick={() => setHidePassword(!hidePassword)}>
                  {hidePassword ? <EyeOffIcon /> : <EyeIcon />}
                </Button>
              </InputGroupAddon>
            </InputGroup>
          </div>

          {alreadyRegistered && (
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
          )}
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
      <Separator className={"my-4"} />
      <div className='flex justify-center'>
        {t('auth.version', { version: APP_VERSION })}
      </div>
    </CardContent>
  </Card>
};
export default SignUpForm;
