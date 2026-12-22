import { Has } from '@/hooks/useGrants';
import { Bell, CalendarClock, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

/** What waits for me: events without my answer and unread notifications. */
export const AttentionRows = ({ unansweredCount, unreadCount }: { unansweredCount: number; unreadCount: number }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (unansweredCount === 0 && unreadCount === 0) return null;
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-2">
      <Has feat="events">
        {unansweredCount > 0 && (
          <AttentionRow
            icon={<CalendarClock />}
            text={t('home.unanswered', { count: unansweredCount })}
            onClick={() => navigate('/training/list')}
          />
        )}
      </Has>
      {unreadCount > 0 && (
        <AttentionRow
          icon={<Bell />}
          text={t('home.unreadNotifications', { count: unreadCount })}
          onClick={() => navigate('/notifications')}
        />
      )}
    </div>
  );
};

const AttentionRow = ({ icon, text, onClick }: { icon: ReactNode; text: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-left text-sm font-medium"
  >
    <span className="text-warning [&>svg]:size-5">{icon}</span>
    <span className="flex-1">{text}</span>
    <ChevronRight className="size-4 text-muted-foreground" />
  </button>
);
