import { Suspense } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { BreadcrumbLabelProvider } from "@/components/breadcrumb-label";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { SiteHeader } from "@/components/site-header";
import { PrivacyProvider } from "@/components/privacy-provider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <BreadcrumbLabelProvider>
        <Suspense>
          <AppSidebar />
        </Suspense>
        <SidebarInset>
          <PrivacyProvider>
            <Suspense
              fallback={
                <header className="sticky top-0 z-10 h-[calc(3rem+env(safe-area-inset-top))] shrink-0 border-b bg-background/80 md:rounded-t-xl" />
              }
            >
              <SiteHeader />
            </Suspense>
            <div className="mx-auto w-full min-w-0 max-w-7xl flex-1 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-6 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pl-[max(1rem,env(safe-area-inset-left))] md:pr-[max(1rem,env(safe-area-inset-right))] md:py-6">
              {children}
            </div>
            <Suspense>
              <MobileBottomNav />
            </Suspense>
          </PrivacyProvider>
        </SidebarInset>
      </BreadcrumbLabelProvider>
    </SidebarProvider>
  );
}
