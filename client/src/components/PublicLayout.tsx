import type { ReactNode } from "react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { DeferredThirdPartyScripts } from "@/components/DeferredThirdPartyScripts";

const SiteFooter = lazy(() => import("@/components/SiteFooter").then(module => ({ default: module.SiteFooter })));
const SubscribePopup = lazy(() => import("@/components/SubscribePopup").then(module => ({ default: module.SubscribePopup })));

export function PublicLayout({ children }: { children: ReactNode }) {
  const [footerReady, setFooterReady] = useState(false);
  const [subscribeReady, setSubscribeReady] = useState(false);
  const footerSentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const activateSubscribe = () => setSubscribeReady(true);
    const fallback = window.setTimeout(activateSubscribe, 60_000);
    window.addEventListener("pointerdown", activateSubscribe, { once: true, passive: true });
    window.addEventListener("keydown", activateSubscribe, { once: true });

    const sentinel = footerSentinelRef.current;
    const footerObserver = sentinel
      ? new IntersectionObserver(
          entries => {
            if (!entries.some(entry => entry.isIntersecting)) return;
            setFooterReady(true);
            footerObserver?.disconnect();
          },
          { rootMargin: "900px 0px" },
        )
      : null;
    if (sentinel && footerObserver) footerObserver.observe(sentinel);

    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener("pointerdown", activateSubscribe);
      window.removeEventListener("keydown", activateSubscribe);
      footerObserver?.disconnect();
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <div ref={footerSentinelRef} aria-hidden="true" className="h-px" />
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
