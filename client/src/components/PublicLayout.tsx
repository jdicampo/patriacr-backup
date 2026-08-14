import type { ReactNode } from "react";
import { lazy, Suspense, useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { DeferredThirdPartyScripts } from "@/components/DeferredThirdPartyScripts";

const SiteFooter = lazy(() => import("@/components/SiteFooter").then(module => ({ default: module.SiteFooter })));
const SubscribePopup = lazy(() => import("@/components/SubscribePopup").then(module => ({ default: module.SubscribePopup })));

export function PublicLayout({ children }: { children: ReactNode }) {
  const [footerReady, setFooterReady] = useState(false);
  const [subscribeReady, setSubscribeReady] = useState(false);

  useEffect(() => {
    const activateFooter = () => setFooterReady(true);
    const activateSubscribe = () => setSubscribeReady(true);
    const fallback = window.setTimeout(() => {
      activateFooter();
      activateSubscribe();
    }, 60_000);
    window.addEventListener("pointerdown", activateSubscribe, { once: true, passive: true });
    window.addEventListener("keydown", activateSubscribe, { once: true });
    window.addEventListener("scroll", activateFooter, { once: true, passive: true });

    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener("pointerdown", activateSubscribe);
      window.removeEventListener("keydown", activateSubscribe);
      window.removeEventListener("scroll", activateFooter);
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      {footerReady && (
        <Suspense fallback={null}>
          <SiteFooter />
        </Suspense>
      )}
      {subscribeReady && (
        <Suspense fallback={null}>
          <SubscribePopup />
        </Suspense>
      )}
      <DeferredThirdPartyScripts />
    </div>
  );
}
