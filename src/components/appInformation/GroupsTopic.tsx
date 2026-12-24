import { Button } from '@/components/ui/button';
import { useGroups } from '@/tanstack/groups';
import { CalendarCheck, Inbox, Send, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Tip, Topic } from './HelpParts';

/** What groups are for and how to join one. */
export const GroupsTopic = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: groups = [] } = useGroups();
  const isGroupAdmin = groups.some((group) => group.user_group_role === 'admin');
  return (
    <Topic id="groups">
      <Tip icon={Send} title={t('help.groups.join.title')}>
        {t('help.groups.join.description')}
      </Tip>
      <Tip icon={CalendarCheck} title={t('help.groups.content.title')}>
        {t('help.groups.content.description')}
      </Tip>
      <Tip icon={Users} title={t('help.groups.otherGroup.title')}>
        {t('help.groups.otherGroup.description')}
      </Tip>
      {isGroupAdmin && (
        <Tip icon={Inbox} title={t('help.groups.requests.title')}>
          {t('help.groups.requests.description')}
        </Tip>
      )}
      <Button variant="secondary" size="lg" className="w-full" onClick={() => navigate('/groups/list')}>
        <Users />
        {t('help.groups.action')}
      </Button>
    </Topic>
  );
};
