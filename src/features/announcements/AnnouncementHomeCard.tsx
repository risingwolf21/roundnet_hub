import { Button } from '@/components/ui/button';
import { useNewAnnouncements } from '@/tanstack/announcements';
import { Megaphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

/** The newest unread announcement on the home page; nothing when all are read. */
export const AnnouncementHomeCard = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [latest, ...more] = useNewAnnouncements();
  if (!latest) return null;

  return (
    <section
      className="flex flex-col gap-2 rounded-xl border border-primary/25 bg-primary/5 p-4"
      aria-label={t('home.newAnnouncement')}
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-primary">
        <Megaphone className="size-4" />
        <span className="truncate">
          {t('home.newAnnouncement')}
          {latest.author_name && ` · ${latest.author_name}`}
        </span>
        {more.length > 0 && (
          <span className="ml-auto shrink-0 font-normal text-muted-foreground">
            {t('home.moreAnnouncements', { count: more.length })}
          </span>
        )}
      </div>
      <h2 className="font-semibold leading-tight break-words">{latest.title}</h2>
      {latest.body && <p className="line-clamp-3 text-sm text-muted-foreground">{latest.body}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button onClick={() => navigate(`/announcements/${latest.id}`)}>{t('home.readAnnouncement')}</Button>
        <Button variant="ghost" onClick={() => navigate('/announcements/list')}>
          {t('home.allAnnouncements')}
        </Button>
      </div>
    </section>
  );
};
