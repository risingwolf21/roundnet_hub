import { Button } from '@/components/ui/button';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { ChartNoAxesColumn } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { AnalyticsOverview } from './analytics/AnalyticsOverview';
import { ReportPage } from './analytics/ReportPage';
import { REPORTS } from './analytics/reports';

/** The overview of all reports, or the report named in the URL (see `analytics/reports.ts`). */
const AdminAnalytics = () => {
  const { report: reportId } = useParams();
  if (!reportId) return <AnalyticsOverview />;
  const report = REPORTS.find((known) => known.id === reportId);
  return report ? <ReportPage key={report.id} report={report} /> : <NotFound />;
};

const NotFound = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ChartNoAxesColumn />
        </EmptyMedia>
        <EmptyTitle>{t('admin.analytics.notFound')}</EmptyTitle>
      </EmptyHeader>
      <Button variant="outline" onClick={() => navigate('/admin/analytics')}>
        {t('admin.analytics.title')}
      </Button>
    </Empty>
  );
};

export default AdminAnalytics;
