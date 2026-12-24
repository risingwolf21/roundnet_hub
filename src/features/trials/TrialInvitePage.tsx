import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useTrialInviteInfo } from '@/tanstack/trials';
import type { GroupWithUserRole } from '@/types/supabaseTypes';
import { BRANDING, TENANT_LOGO } from '@/utils';
import { LinkIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { useApplication } from '../auth/ApplicationContext';
import { GuestForm } from './invite/GuestForm';
import { InviteDetails } from './invite/InviteDetails';
import { type JoinTrialState, useJoinTrial } from './invite/useJoinTrial';

type Invite = NonNullable<ReturnType<typeof useTrialInviteInfo>['data']>;

/** The page behind a trial invite link (/probe/<token>), for guests and for people with an account. */
const TrialInvitePage = () => {
  const { token = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: invite, isLoading } = useTrialInviteInfo(token);
  const joining = useJoinTrial(token);

  if (isLoading) {
    return (
      <InviteCard heading={null} error={joining.error}>
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      </InviteCard>
    );
  }
  if (!invite?.valid) {
    return (
      <InviteCard
        error={joining.error}
        heading={
          <div className="flex flex-col gap-1">
            <CardTitle className="text-xl">{t('trials.invite.invalidTitle')}</CardTitle>
            <CardDescription>{t('trials.invite.invalidDescription')}</CardDescription>
          </div>
        }
      >
        <Button className="w-full" variant="outline" onClick={() => navigate('/')}>
          {t('trials.invite.toApp')}
        </Button>
      </InviteCard>
    );
  }
  return (
    <InviteCard
      error={joining.error}
      heading={
        <div className="flex flex-col gap-1">
          <CardTitle className="text-2xl">{t('trials.invite.title')}</CardTitle>
          <CardDescription>{t('trials.invite.invitedTo', { group: invite.group_name })}</CardDescription>
        </div>
      }
    >
      <InviteDetails eventLimit={invite.event_limit} />
      <JoinTrial token={token} invite={invite} joining={joining} />
    </InviteCard>
  );
};

/** The frame of the page with the logo of the community. */
const InviteCard = ({
  heading,
  error,
  children,
}: {
  heading: ReactNode;
  error: string | null;
  children: ReactNode;
}) => (
  <div className="relative flex min-h-screen items-center justify-center px-4 py-10 pt-safe-top pb-safe-bottom">
    <Card className="z-1 w-full border-none shadow-md sm:max-w-md">
      <CardHeader className="items-center gap-3 text-center">
        <div className="flex justify-center">
          <img src={TENANT_LOGO} alt="" className="max-h-20 max-w-20 object-cover" />
        </div>
        <div className="text-xs font-medium text-muted-foreground">{BRANDING.title}</div>
        {heading}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* Inline, not a toast: the toaster lives in the main layout, which this page is not part of. */}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {children}
      </CardContent>
    </Card>
  </div>
);

const JoinTrial = ({ token, invite, joining }: { token: string; invite: Invite; joining: JoinTrialState }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useApplication();

  if (!user) return <GuestForm token={token} busy={joining.busy} onStart={joining.joinAsGuest} />;

  const isMember = (user.groups as GroupWithUserRole[]).some(
    (group) => group.id === invite.group_id && group.user_role !== 'joinRequested'
  );
  if (isMember) {
    return (
      <Button className="w-full" onClick={() => navigate('/home', { replace: true })}>
        {t('trials.invite.alreadyMember')}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{t('trials.invite.signedInAs', { name: user.displayName })}</p>
      <Button className="h-11 w-full" disabled={joining.busy} onClick={joining.join}>
        {joining.busy ? <Spinner /> : <LinkIcon aria-hidden />}
        {t('trials.invite.start')}
      </Button>
    </div>
  );
};

export default TrialInvitePage;
