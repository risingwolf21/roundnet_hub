import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useGrants } from '@/features/auth/GrantsContext';
import { useExpiredTrialGroupIds } from '@/tanstack/notifications';
import { Clock, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Explains why the user isn't in a group yet: an admin has to answer the request, or their trial has ended. */
export const RequestPendingSheet = ({ group, onClose }: { group: Group | null; onClose: () => void }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: expiredTrialGroupIds = [] } = useExpiredTrialGroupIds(user);

  return (
    <Sheet open={group !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" className="rounded-t-xl pb-safe-bottom">
        {group && (
          <>
            <SheetHeader className="items-center text-center pt-2">
              {expiredTrialGroupIds.includes(group.id) ? (
                <>
                  <div className="rounded-full bg-warning/10 p-3 mb-1">
                    <Clock className="size-6 text-warning" />
                  </div>
                  <SheetTitle>{t('groups.trialExpiredSheet.title')}</SheetTitle>
                  <SheetDescription>{t('groups.trialExpiredSheet.body', { group: group.name })}</SheetDescription>
                </>
              ) : (
                <>
                  <div className="rounded-full bg-info/10 p-3 mb-1">
                    <Info className="size-6 text-info" />
                  </div>
                  <SheetTitle>{t('groups.joinRequestedSheet.title')}</SheetTitle>
                  <SheetDescription>{t('groups.joinRequestedSheet.body')}</SheetDescription>
                </>
              )}
            </SheetHeader>
            <SheetFooter>
              <Button variant="outline" className="w-full" onClick={onClose}>
                {t('common.close')}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
