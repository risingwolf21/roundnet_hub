import { Badge } from '@/components/ui/badge';
import { Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type Props = {
  kind: 'group' | 'user';
  permissionCount: number;
  featureCount: number;
  /** The groups a user inherits grants from. */
  groups: string[];
};

export const GrantsSummary = ({ kind, permissionCount, featureCount, groups }: Props) => {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t(kind === 'user' ? 'grants.totalUser' : 'grants.totalGroup')}
      </div>
      <div className="mt-1 flex flex-wrap gap-2">
        <Badge variant="default">{t('grants.permissionCount', { count: permissionCount })}</Badge>
        <Badge variant="default">{t('grants.featureCount', { count: featureCount })}</Badge>
      </div>
      {kind === 'user' && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="size-3.5" />
            <span>{t(groups.length > 0 ? 'grants.inheritsFrom' : 'grants.noGroupGrants')}</span>
            {groups.map((group) => (
              <Badge key={group} variant="info">
                {group}
              </Badge>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t('grants.directHint')}</p>
        </>
      )}
    </div>
  );
};
