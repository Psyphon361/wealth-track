"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartPie, LayoutDashboard, PanelLeftClose, PanelLeftOpen, Trash2 } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { PortfolioSidebarNav } from "@/components/portfolio/portfolio-sidebar-nav";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

export function AppSidebar() {
  const pathname = usePathname();
  const { state, isMobile, setOpenMobile, toggleSidebar } = useSidebar();
  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };
  const collapsed = state === "collapsed";
  return (
    <TooltipProvider delay={150}>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" tooltip="Wealth Tracker" className="[&_svg]:size-8 group-data-[collapsible=icon]:h-12!" render={<Link href="/dashboard" onClick={closeMobile} />}>
                <BrandLogo className="size-8 shrink-0" />
                <span className="truncate text-[13.5px] font-semibold">Wealth Tracker</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname.startsWith("/dashboard")}
                    tooltip="Dashboard"
                    className="text-[13.5px]"
                    render={<Link href="/dashboard" onClick={closeMobile} />}
                  >
                    <LayoutDashboard />
                    <span>Dashboard</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <PortfolioSidebarNav />
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname.startsWith("/analytics")}
                    tooltip="Analytics"
                    className="text-[13.5px]"
                    render={<Link href="/analytics" onClick={closeMobile} />}
                  >
                    <ChartPie />
                    <span>Analytics</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="shrink-0">
          <SidebarMenu>
            <SidebarMenuItem className="hidden md:block">
              <SidebarMenuButton
                onClick={toggleSidebar}
                tooltip={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!collapsed}
                className="text-[13.5px] text-muted-foreground"
              >
                {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
                <span>Collapse</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={pathname.startsWith("/deleted")}
                tooltip="Recently deleted"
                className="text-[13.5px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:bg-destructive/10 focus-visible:text-destructive data-active:bg-destructive/10 data-active:text-destructive [&>svg]:text-destructive/70 hover:[&>svg]:text-destructive focus-visible:[&>svg]:text-destructive data-active:[&>svg]:text-destructive"
                render={<Link href="/deleted" onClick={closeMobile} />}
              >
                <Trash2 />
                <span>Recently deleted</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail className="after:inset-y-6 after:rounded-full group-data-[collapsible=icon]:after:translate-x-[calc(0.5rem-2px)]" />
      </Sidebar>
    </TooltipProvider>
  );
}
