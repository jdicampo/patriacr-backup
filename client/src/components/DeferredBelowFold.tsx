import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * Defers secondary homepage regions until the reader approaches them. The held
 * space keeps scrolling stable, while images inside the region are not mounted
 * (and therefore cannot consume bandwidth) during the initial article paint.
 */
export function DeferredBelowFold({
  children,
  minHeight = 440,
}: {
  children: ReactNode;
  minHeight?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || ready) return;
    const observer = new IntersectionObserver(
      entries => {
        if (!entries[0]?.isIntersecting) return;
        setReady(true);
        observer.disconnect();
      },
      { rootMargin: "420px 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready]);

  return (
    <div ref={ref} style={!ready ? { minHeight } : undefined}>
      {ready ? children : null}
    </div>
  );
}
