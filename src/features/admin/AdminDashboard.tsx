import { AppBar } from '@/components/ui/appbar';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { AttentionCard } from './dashboard/AttentionCard';
import { ToolRow } from './dashboard/DashboardRows';
import { InsightTiles } from './dashboard/InsightTiles';
import { useAdminTools } from './useAdminTools';

/** The admin start page: what waits for the admin, a few numbers, and all tools the admin may use. */
const AdminDashboard = () => {
  const { t } = useTranslation();
  const { user, hasPerm } = useGrants();
  const showAttention = hasPerm('drinks.confirm.payments') || hasPerm('groups.manage.admin');
  const showInsights = hasPerm('event.manage.attendees') || hasPerm('admin.analytics.view');

  return (
    <div>
      <AppBar title={t('admin.dashboard.title')} user={user} />
      <main className="flex-1 size-full pb-safe-bottom">
        <div className="mx-auto w-full max-w-6xl p-4 flex flex-col gap-4">
          {showAttention && (
            <section>
              <Heading title={t('admin.dashboard.needsAttention')} className="mb-2" />
              <AttentionCard />
            </section>
          )}
          {showInsights && (
            <>
              <Heading title={t('admin.dashboard.insights')} className="-mb-2" />
              <InsightTiles />
            </>
          )}
          <Tools />
        </div>
      </main>
    </div>
  );
};

const Heading = ({ title, className }: { title: string; className: string }) => (
  <h3 className={cn('text-xs font-semibold text-muted-foreground uppercase tracking-wide px-0.5', className)}>
    {title}
  </h3>
);

/** Tool groups sit side by side on wider screens, in the phone's order. */
const Tools = () => {
  const navigate = useNavigate();
  const toolGroups = useAdminTools();
  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start xl:grid-cols-3">
      {toolGroups.map((group) => (
        <section key={group.key}>
          <Heading title={group.title} className="mb-2" />
          <Card className="gap-0 divide-y overflow-hidden py-0">
            {group.items.map((tool) => (
              <ToolRow
                key={tool.path}
                icon={tool.icon}
                title={tool.title}
                description={tool.description}
                badge={tool.badge}
                onClick={() => navigate(tool.path)}
              />
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
};

export default AdminDashboard;
