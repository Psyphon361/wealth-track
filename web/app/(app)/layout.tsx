import { Suspense } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { BreadcrumbLabelProvider } from "@/components/breadcrumb-label";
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
                <header className="sticky top-0 z-10 h-12 shrink-0 border-b bg-background/80 md:rounded-t-xl" />
              }
            >
              <SiteHeader />
            </Suspense>
            <div className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-3 py-6 md:px-4">
              {children}
            </div>
          </PrivacyProvider>
        </SidebarInset>
      </BreadcrumbLabelProvider>
    </SidebarProvider>
  );
}
