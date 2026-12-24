import { AppBadge } from '@/features/pwa/AppBadge';
import { useIsWide } from '@/hooks/use-mobile';
import React from 'react';
import { SidebarProvider } from '../ui/sidebar';
import { Toaster } from '../ui/sonner';
import { BottomTabBar } from './BottomTabBar';
import { AppSidebar } from './SidebarContent';

const MainLayout = ({ children }: { children: React.ReactNode }) => {
  // Tablets get an icon bar, wide screens the full sidebar; phones get the tab bar at the bottom.
  const isWide = useIsWide();
  // The page scrolls in its own column, never the window: iOS shifts fixed bars (the tab bar) while the window
  // scrolls, often after the keyboard was open (WebKit bug 297779).
  return (
    <div className="with-tab-bar flex h-dvh w-full">
      <SidebarProvider open={isWide}>
        <AppSidebar />
        <Toaster />
        <AppBadge />
        <div
          id="page-scroll"
          className="flex flex-1 flex-col size-full overflow-y-auto overscroll-none *:shrink-0 pl-safe-left pr-safe-right pb-[var(--tab-bar)] md:pl-0"
        >
          {children}
        </div>
        <BottomTabBar />
      </SidebarProvider>
    </div>
  );
};

export default MainLayout;
