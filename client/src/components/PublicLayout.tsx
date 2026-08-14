import type { ReactNode } from "react";
import { lazy, Suspense, useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { DeferredThirdPartyScripts } from "@/components/DeferredThirdPartyScripts";

const SiteFooter = lazy(() => import("@/components/SiteFooter").then(module => ({ default: module.SiteFooter })));
const SubscribePopup = lazy(() => import("@/components/SubscribePopup").then(module => ({ default: module.SubscribePopup })));

export function PublicLayout({ children }: { children: ReactNode }) {
  const [supportingUiReady, setSupportingUiReady] = useState(false);

  useEffect(() => {
    const activate = () => setSupportingUiReady(true);
    const fallback = window.setTimeout(activate, 2_500);
    window.addEventListener("pointerdown", activate, { once: true, passive: true });
    window.addEventListener("keydown", activate, { once: true });
    window.addEventListener("scroll", activate, { once: true, passive: true });

    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
      window.removeEventListener("scroll", activate);
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      {supportingUiReady && (
        <Suspense fallback={null}>
          <SiteFooter />
          <SubscribePopup />
        </Suspense>
      )}
      <DeferredThirdPartyScripts />
    </div>
  );
}
