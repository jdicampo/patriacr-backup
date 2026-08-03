import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { CONFIG_KEYS, SECTION_LIST } from "@shared/sections";
import { Menu, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SocialLinks } from "@/components/SocialLinks";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { LOGO_URL, configValue } from "@/lib/site";
import { cn } from "@/lib/utils";

const todayLabel = () =>
  new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

/**
 * Header search affordance. The magnifier expands into an inline field so the
 * section bar keeps its height, and submitting navigates to /buscar?q=...
 * On mobile the field is always visible inside the drawer instead.
 */
function SearchBox() {
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const go = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = term.trim();
    if (clean.length < 2) return;
    navigate(`/buscar?q=${encodeURIComponent(clean)}`);
    setOpen(false);
    setTerm("");
  };

  return (
    <div className="flex items-center justify-end">
      <form
        onSubmit={go}
        className={cn(
          "flex items-center overflow-hidden transition-[width,opacity] duration-200",
          open ? "w-56 opacity-100" : "w-0 opacity-0"
        )}
        style={{ transitionTimingFunction: "cubic-bezier(0.23,1,0.32,1)" }}>
        <Input
          ref={inputRef}
          value={term}
          onChange={event => setTerm(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Escape") {
              setOpen(false);
              setTerm("");
            }
          }}
          placeholder="Buscar noticias..."
          aria-label="Buscar noticias"
          tabIndex={open ? 0 : -1}
          className="h-8 rounded-none border-0 border-b border-border bg-transparent px-2 text-sm shadow-none focus-visible:ring-0" />
      </form>
      <button
        type="button"
        aria-label={open ? "Cerrar búsqueda" : "Buscar noticias"}
        onClick={() => {
          if (open && term.trim().length >= 2) {
            navigate(`/buscar?q=${encodeURIComponent(term.trim())}`);
            setTerm("");
            setOpen(false);
            return;
          }
          setOpen(value => !value);
        }}
        className="ml-1 rounded-sm p-1.5 text-muted-foreground transition-colors hover:text-primary">
        {open && !term ? (
          <X className="h-4 w-4" />
        ) : (
          <Search className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}

/** Always-visible search field inside the mobile drawer. */
function MobileSearchForm() {
  const [, navigate] = useLocation();
  const [term, setTerm] = useState("");

  const go = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = term.trim();
    if (clean.length < 2) return;
    navigate(`/buscar?q=${encodeURIComponent(clean)}`);
    setTerm("");
  };

  return (
    <form onSubmit={go} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={term}
        onChange={event => setTerm(event.target.value)}
        placeholder="Buscar noticias..."
        aria-label="Buscar noticias"
        className="h-10 pl-9 text-base" />
    </form>
  );
}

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
          className="mx-auto flex flex-col items-center md:mx-0 md:flex-1 md:items-start">
          <img
            src={LOGO_URL}
            alt="PatriaCR"
            className="h-[5.5rem] w-auto sm:h-24 md:h-32 lg:h-36"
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
        </div>

        <div className="w-10 md:hidden" />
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
          <SearchBox />
        </div>
      </nav>

      {/* Mobile drawer */}
      {mobileOpen && (
        <nav className="border-t border-border bg-background md:hidden">
          <ul className="container grid grid-cols-2 gap-x-4 py-3">
            <li className="col-span-2 pb-3">
              <MobileSearchForm />
            </li>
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
