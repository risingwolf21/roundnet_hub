import { AppBar } from '@/components/ui/appbar';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsWide } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

/** Grey placeholders in the shape of the event page while it loads. */
export const EventInformationSkeleton = () => {
  const isWide = useIsWide();
  return (
    <div className="flex flex-col h-full w-full bg-background text-foreground overscroll-none min-h-0">
      <div className="shrink-0 bg-background relative z-10">
        <AppBar className="!border-b !shadow-sm" title={''} primaryAction={isWide ? null : 'back'} user={null as any} />
      </div>

      <main className="flex-1 relative flex flex-col min-h-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto overscroll-none w-full relative min-h-0">
          <div
            className={cn(
              'mx-auto w-full p-4 space-y-4 pb-[calc(2rem+env(safe-area-inset-bottom))]',
              !isWide && 'max-w-2xl'
            )}
          >
            <Card className="border-t-4 border-t-muted">
              <CardHeader className="pb-4">
                <div className="space-y-3">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-7 w-3/4" />
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3">
                    <Skeleton className="h-5 w-5 rounded-full shrink-0" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Skeleton className="h-5 w-5 rounded-full shrink-0" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Skeleton className="h-5 w-5 rounded-full shrink-0" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-y-4 pt-2">
                  <Skeleton className="h-4 w-32" />
                  <div className="flex gap-2">
                    <Skeleton className="h-10 flex-1 rounded-md" />
                    <Skeleton className="h-10 flex-1 rounded-md" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="w-full mt-6 space-y-4">
              <div className="flex w-full gap-2 h-12 p-1 bg-muted/50 rounded-md">
                <Skeleton className="h-full w-1/3 rounded-sm" />
                <Skeleton className="h-full w-1/3 rounded-sm" />
                <Skeleton className="h-full w-1/3 rounded-sm" />
              </div>

              <Card className="pt-0">
                <CardHeader className="border-b !py-4">
                  <Skeleton className="h-5 w-32" />
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-4 w-4/6" />
                  </div>

                  <Skeleton className="h-[1px] w-full my-4" />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-4 rounded-full" />
                      <div className="space-y-1">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-4 w-24" />
                      </div>
                    </div>
                  </div>

                  <Skeleton className="h-[1px] w-full my-4" />

                  <div className="space-y-3">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-48 w-full rounded-lg" />
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
