
import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { CONFIG_KEYS, SECTION_LIST } from "@shared/sections";
import { Menu, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SocialLinks } from "@/components/SocialLinks";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { LOGO_URL, configValue } from "@/lib/site";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";

function ExchangeRateWidget({
  variant,
  data,
}: {
  variant: "desktop" | "mobile";
  data?: { compra: number; venta: number };
}) {
  const compra = data?.compra ?? 446.85;
  const venta = data?.venta ?? 452.18;

  if (variant === "desktop") {
    return (
      <div className="mt-2 hidden min-h-6 min-w-[19rem] items-center justify-end gap-2 rounded-sm border-t border-border/70 pt-1.5 text-[0.68rem] uppercase tracking-[0.12em] text-muted-foreground/80 md:flex tabular-nums">
        <span className="font-semibold text-foreground/75">BCCR:</span>
        <span>Compra: <strong className="font-mono font-medium text-foreground">₡{compra.toFixed(2)}</strong></span>
        <span className="text-muted-foreground/35">|</span>
        <span>Venta: <strong className="font-mono font-medium text-foreground">₡{venta.toFixed(2)}</strong></span>
      </div>
    );
  }

  return (
    <div className="min-w-[10.25rem] rounded-md border border-border/70 bg-muted/25 px-2 py-1 text-right shadow-sm sm:px-2.5">
      <span className="text-[0.58rem] font-semibold uppercase tracking-[0.12em] text-foreground/75">Dólar BCCR</span>
      <div className="mt-0.5 flex items-center gap-1 font-mono text-[0.66rem] text-foreground">
        <span>C: ₡{compra.toFixed(2)}</span>
        <span className="text-muted-foreground/40">·</span>
        <span>V: ₡{venta.toFixed(2)}</span>
      </div>
    </div>
  );
}


const todayLabel = () =>
  new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

/**
 * Masthead + section navigation. The nameplate sits centered above a full-width
 * section bar, echoing the NYTimes structure but with a compact sticky rail that
 * keeps the sections reachable while scrolling.
 */
export function SiteHeader() {
  const [location] = useLocation();
  const { config } = useSiteConfig();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [exchangeReady, setExchangeReady] = useState(false);
  const { data: exchangeRate } = trpc.site.exchangeRate.useQuery(undefined, {
    enabled: exchangeReady,
    refetchOnWindowFocus: false,
    staleTime: 1800_000,
  });

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 220);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location]);

  useEffect(() => {
    const activateExchange = () => setExchangeReady(true);
    const fallback = window.setTimeout(activateExchange, 5_000);
    window.addEventListener("pointerdown", activateExchange, { once: true, passive: true });
    window.addEventListener("keydown", activateExchange, { once: true });
    window.addEventListener("scroll", activateExchange, { once: true, passive: true });
    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener("pointerdown", activateExchange);
      window.removeEventListener("keydown", activateExchange);
      window.removeEventListener("scroll", activateExchange);
    };
  }, []);

  const tagline = configValue(config, CONFIG_KEYS.siteTagline);

  return (
    <header className="border-b border-foreground/15 bg-background">
      {/* Utility strip */}
      <div className="hidden border-b border-border md:block">
        <div className="container flex h-9 items-center justify-between text-xs text-muted-foreground">
          <span className="capitalize">{todayLabel()}</span>
          <div className="flex items-center gap-4">
            <Link
              href="/contacto"
              className="transition-colors hover:text-foreground">
              Contacto
            </Link>
            <Link
              href="/dashboard"
              className="transition-colors hover:text-foreground">
              Redacción
            </Link>
            <SocialLinks size="sm" />
          </div>
        </div>
      </div>

      {/* Nameplate */}
      <div className="container relative flex items-center justify-between gap-4 py-4 md:py-6">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Abrir menu"
          onClick={() => setMobileOpen(value => !value)}>
          {mobileOpen ? <X /> : <Menu />}
        </Button>

        <div className="mx-auto flex flex-col items-center md:mx-0 md:flex-1 md:items-start">
          <Link href="/">
            <img
              src={LOGO_URL}
              alt="PatriaCR"
              width={384}
              height={140}
              className="h-[5.5rem] w-auto sm:h-24 md:h-24"
              loading="eager" />
          </Link>
        </div>

        <div className="hidden min-h-[8.1rem] flex-col items-end gap-2 md:ml-auto md:flex md:w-[34%]">
          <ExchangeRateWidget variant="desktop" data={exchangeRate} />
          <p className="max-w-xs text-right text-sm italic text-muted-foreground">
            {tagline}
          </p>
          <Link
            href="/contacto"
            className="kicker text-primary transition-opacity hover:opacity-70">
            Envienos su denuncia
          </Link>
        </div>

        {/* Mobile top-right TDC */}
        <div className="md:hidden">
          <ExchangeRateWidget variant="mobile" data={exchangeRate} />
        </div>
      </div>

      {/* Section bar */}
      <nav
        className={cn(
          "hidden border-t border-foreground/15 bg-background md:block",
          compact && "sticky top-0 z-40 shadow-sm"
        )}>
        <div className="container flex h-11 items-center justify-between">
          <ul className="flex items-center gap-1">
            <li>
              <Link
                href="/"
                className={cn(
                  "block rounded-sm px-2.5 py-1.5 text-[0.82rem] font-semibold uppercase tracking-wide transition-colors",
                  location === "/"
                    ? "text-primary"
                    : "text-foreground/80 hover:text-primary"
                )}>
                Portada
              </Link>
            </li>
            {SECTION_LIST.map(section => {
              const href = `/seccion/${section.slug}`;
              const active = location.startsWith(href);
              return (
                <li key={section.slug}>
                  <Link
                    href={href}
                    className={cn(
                      "block rounded-sm px-2.5 py-1.5 text-[0.82rem] font-semibold uppercase tracking-wide transition-colors",
                      active
                        ? "text-primary"
                        : "text-foreground/80 hover:text-primary"
                    )}>
                    {section.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <Search className="h-4 w-4 text-muted-foreground" />
        </div>
      </nav>

      {/* Mobile drawer */}
      {mobileOpen && (
        <nav className="border-t border-border bg-background md:hidden">
          <ul className="container grid grid-cols-2 gap-x-4 py-3">
            <li className="col-span-2">
              <Link
                href="/"
                className="block border-b border-border py-2.5 text-sm font-semibold uppercase tracking-wide">
                Portada
              </Link>
            </li>
            {SECTION_LIST.map(section => (
              <li key={section.slug}>
                <Link
                  href={`/seccion/${section.slug}`}
                  className="block border-b border-border py-2.5 text-sm font-medium">
                  {section.label}
                </Link>
              </li>
            ))}
            <li className="col-span-2 flex items-center justify-between pt-3">
              <Link href="/contacto" className="text-sm font-medium">
                Contacto
              </Link>
              <SocialLinks size="sm" />
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
