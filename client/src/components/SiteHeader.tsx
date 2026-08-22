import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { CONFIG_KEYS, SECTION_LIST } from "@shared/sections";
import { Menu, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SocialLinks } from "@/components/SocialLinks";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { LOGO_URL, configValue } from "@/lib/site";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

const todayLabel = () =>
  new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

const crc = (value: number) =>
  new Intl.NumberFormat("es-CR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const DISPLAY_FALLBACK_RATE = { buy: 446.12, sell: 451.89 };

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
  const { data: exchangeRate } = trpc.site.exchangeRate.useQuery(undefined, {
    staleTime: 60 * 60 * 1000,
    retry: 1,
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

  const tagline = configValue(config, CONFIG_KEYS.siteTagline);
  const displayedRate = exchangeRate ?? DISPLAY_FALLBACK_RATE;
  const exchangeLabel = `C ¢${crc(displayedRate.buy)} · V ¢${crc(displayedRate.sell)}`;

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

        <Link
          href="/"
          className="mx-auto flex flex-col items-center pt-16 md:mx-0 md:flex-1 md:items-start md:pt-0">
          <img
            src={LOGO_URL}
            alt="PatriaCR"
            className="h-[5.5rem] w-auto sm:h-24 md:h-24"
            loading="eager" />
        </Link>

        <div className="hidden flex-1 flex-col items-end gap-1 md:flex">
          <p className="max-w-xs text-right text-sm italic text-muted-foreground">
            {tagline}
          </p>
          <Link
            href="/contacto"
            className="kicker text-primary transition-opacity hover:opacity-70">
            Envienos su denuncia
          </Link>
          <p
            className="mt-1 rounded-sm border border-border bg-muted/45 px-2 py-1 font-sans text-[0.69rem] tabular-nums text-muted-foreground"
            aria-label="Tipo de cambio de referencia del dólar según el BCCR">
            <span className="mr-1 font-semibold uppercase tracking-wide text-foreground">
              USD · BCCR
            </span>
            {exchangeLabel}
          </p>
        </div>

        <div
          className="absolute right-3 top-2 max-w-[7.2rem] rounded-sm border border-border bg-background/95 px-1.5 py-1 text-right font-sans text-[0.57rem] leading-tight text-muted-foreground shadow-sm md:hidden"
          aria-label="Tipo de cambio de referencia del dólar según el BCCR">
          <span className="block font-semibold uppercase tracking-wide text-foreground">
            USD · BCCR
          </span>
          <span className="block whitespace-nowrap">{exchangeLabel}</span>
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
