import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import type { TrialInvite } from '@/repository/TrialRepository';
import { Share2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDayFormat } from './useDayFormat';

type Props = { invite: TrialInvite; turningOff: boolean; onShare: () => void; onTurnOff: () => void };

/** One invite link, with how often it was used. */
export const InviteRow = ({ invite, turningOff, onShare, onTurnOff }: Props) => {
  const { t } = useTranslation();
  const formatDay = useDayFormat();
  const { token, event_limit, uses, max_uses, expires_at } = invite;

  const details = [
    t('trials.links.trainings', { count: event_limit }),
    max_uses === null ? t('trials.links.uses', { count: uses }) : t('trials.links.usesOf', { uses, max: max_uses }),
    expires_at && t('trials.links.until', { date: formatDay(new Date(expires_at)) }),
  ];

  return (
    <Item variant="outline" size="sm">
      <ItemContent>
        <ItemTitle className="min-w-0">
          <span className="truncate font-mono text-xs">…/probe/{token.slice(0, 6)}</span>
          <EndedBadge invite={invite} />
        </ItemTitle>
        <ItemDescription>{details.filter(Boolean).join(' · ')}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button variant="ghost" size="icon-lg" aria-label={t('trials.links.share')} onClick={onShare}>
          <Share2 />
        </Button>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label={t('trials.links.deactivate')}
          disabled={turningOff}
          onClick={onTurnOff}
        >
          <X />
        </Button>
      </ItemActions>
    </Item>
  );
};

/** Why a link no longer works, if so. */
const EndedBadge = ({ invite: { expires_at, uses, max_uses } }: { invite: TrialInvite }) => {
  const { t } = useTranslation();
  if (expires_at && new Date(expires_at) < new Date()) {
    return <Badge variant="warning">{t('trials.links.expired')}</Badge>;
  }
  if (max_uses !== null && uses >= max_uses) return <Badge variant="warning">{t('trials.links.full')}</Badge>;
  return null;
};
