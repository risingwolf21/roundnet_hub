import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { type useBundesligaSeason, useSetBundesligaSeason } from '@/features/bundesliga/useBundesliga';
import { CalendarRange } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { TopicCard } from './RefreshParts';

/** ".../tournaments/123-bundesliga-2026", or only its last part. */
const TOURNAMENT_LINK = /(^|\/tournaments\/)\d+-[a-z0-9-]+/i;

type Season = NonNullable<ReturnType<typeof useBundesligaSeason>['data']>;

/** Shows the season and sets it by its playerzone link. */
export const SeasonCard = ({ season, locked }: { season: Season | null | undefined; locked: boolean }) => {
  const { t } = useTranslation();
  const setSeason = useSetBundesligaSeason();
  const [link, setLink] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const linkValid = TOURNAMENT_LINK.test(link.trim());
  const showError = submitted && !linkValid;

  const save = () => {
    setSubmitted(true);
    if (!linkValid) return;
    setSeason.mutate(link.trim(), {
      onSuccess: (saved) => {
        toast.success(
          t('admin.bundesliga.seasonSaved', { name: saved.season.name ?? '', count: saved.leagues.length })
        );
        setLink('');
        setSubmitted(false);
      },
      onError: (error) => toast.error(error.message),
    });
  };

  return (
    <TopicCard icon={CalendarRange} title={t('admin.bundesliga.season')}>
      {season ? (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">{season.name ?? season.tournament_slug}</span>
          <code className="truncate text-xs text-muted-foreground">{season.tournament_slug}</code>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t('admin.bundesliga.noSeason')}</p>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="bl-season-link" className="text-sm font-medium">
          {t('admin.bundesliga.linkLabel')}
        </label>
        <Input
          id="bl-season-link"
          type="url"
          inputMode="url"
          placeholder="https://playerzone.roundnetgermany.de/tournaments/…"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          aria-invalid={showError}
          aria-describedby="bl-season-link-hint"
        />
        <p
          id="bl-season-link-hint"
          className={showError ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
        >
          {showError ? t('admin.bundesliga.linkInvalid') : t('admin.bundesliga.linkHint')}
        </p>
      </div>
      <Button variant="outline" className="w-full" disabled={setSeason.isPending || locked} onClick={save}>
        {setSeason.isPending && <Spinner />}
        {t('admin.bundesliga.saveSeason')}
      </Button>
    </TopicCard>
  );
};
