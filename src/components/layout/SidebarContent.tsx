import { SidebarUpdateDownload } from '@/features/pwa/AppUpdate';
import { Has } from '@/hooks/useGrants';
import { useLocation, useNavigate } from 'react-router';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from '../ui/sidebar';
import { formatBadge, useNavCategories } from './navigation';

export function AppSidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const categories = useNavCategories();

  const { setOpenMobile } = useSidebar();
  const tab = location.pathname.substring(1) || 'home';

  return (
    <Sidebar collapsible="icon">
      <SidebarContent className="pt-safe-top pb-safe-bottom overscroll-none">
        {categories.map((category, index) => {
          const CategoryContent = (
            <SidebarGroup key={category.key}>
              {category.header && <SidebarGroupLabel>{category.header}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu className="gap-y-4">
                  {category.children.map((item) => {
                    // Sub-pages keep their section highlighted (e.g. /admin/users → Übersicht).
                    const isActive = !!item.path && (tab === item.path || tab.startsWith(`${item.path}/`));

                    const component = (
                      <SidebarMenuItem key={item.path}>
                        <SidebarMenuButton
                          isActive={isActive}
                          onClick={() => {
                            if (item.path) {
                              setOpenMobile(false);
                              navigate(`/${item.path}`);
                            } else if (item.onClick) {
                              item.onClick();
                            }
                          }}
                          tooltip={item.title}
                        >
                          {item.icon}
                          <div className="text-lg ml-2">{item.title}</div>
                        </SidebarMenuButton>

                        {/* Optionales Badge (z.B. für offene Anfragen) */}
                        {!!item.badge && (
                          <SidebarMenuBadge>
                            <div className="text-sm leading-none font-bold">{formatBadge(item.badge)}</div>
                          </SidebarMenuBadge>
                        )}
                      </SidebarMenuItem>
                    );
                    if (item.permission) {
                      return (
                        <Has
                          key={item.path}
                          feat={item.permission.feat}
                          perm={item.permission.perm}
                          any={item.permission.any}
                          fallback={<></>}
                        >
                          {component}
                        </Has>
                      );
                    }
                    return component;
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );

          // Überprüfe Berechtigungen für die ganze Gruppe
          if (category.permission) {
            return (
              <Has
                key={category.key}
                feat={category.permission.feat}
                perm={category.permission.perm}
                any={category.permission.any}
                fallback={<></>}
              >
                {CategoryContent}
                {index < categories.length - 1 && <SidebarSeparator />}
              </Has>
            );
          }

          return (
            <div key={category.key}>
              {CategoryContent}
              {index < categories.length - 1 && <SidebarSeparator />}
            </div>
          );
        })}
      </SidebarContent>
      <SidebarUpdateDownload />
    </Sidebar>
  );
}
