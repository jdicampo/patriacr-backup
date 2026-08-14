import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SubscribePopup } from "@/components/SubscribePopup";
import { DeferredThirdPartyScripts } from "@/components/DeferredThirdPartyScripts";

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <SubscribePopup />
      <DeferredThirdPartyScripts />
    </div>
  );
}
