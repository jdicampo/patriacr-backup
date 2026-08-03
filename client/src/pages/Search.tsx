import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { SECTIONS, SECTION_LIST, type SectionKey } from "@shared/sections";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search as SearchIcon,
  X,
} from "lucide-react";
import { AdSlot } from "@/components/AdSlot";
import { SectionTag, type PublicArticle } from "@/components/ArticleCards";
import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { relativeTime, readingMinutes } from "@/lib/site";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";

const PAGE_SIZE = 12;
const ALL = "todas";

/** Reads the `q` and `seccion` params from the current URL. */
const readParams = () => {
  if (typeof window === "undefined") return { q: "", section: ALL };
  const params = new URLSearchParams(window.location.search);
  return {
    q: params.get("q") ?? "",
    section: params.get("seccion") ?? ALL,
  };
};

/**
 * Wraps every occurrence of the query inside the text with a highlight, so the
 * reader immediately sees why a result matched. Matching is accent-insensitive
 * only for exact byte matches; that is enough for the common case.
 */
function Highlight({ text, term }: { text: string; term: string }) {
  const trimmed = term.trim();
  if (trimmed.length < 2) return <>{text}</>;

  const lowerText = text.toLowerCase();
  const lowerTerm = trimmed.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const found = lowerText.indexOf(lowerTerm, cursor);
    if (found === -1) {
      parts.push(text.slice(cursor));
      break;
    }
    if (found > cursor) parts.push(text.slice(cursor, found));
    parts.push(
      <mark
        key={`${found}-${parts.length}`}
        className="bg-primary/15 text-foreground">
        {text.slice(found, found + trimmed.length)}
      </mark>
    );
    cursor = found + trimmed.length;
  }

  return <>{parts}</>;
}

export default function Search() {
  const [location, navigate] = useLocation();
  const initial = readParams();

  // `draft` is what the user is typing; `query` is what we actually search for.
  const [draft, setDraft] = useState(initial.q);
  const [query, setQuery] = useState(initial.q);
  const [filter, setFilter] = useState(initial.section);
  const [page, setPage] = useState(1);

  useEffect(() => {
    document.title = query
      ? `Buscar: ${query} | PatriaCR`
      : "Buscar noticias | PatriaCR";
    return () => {
      document.title = "PatriaCR | Noticias de Costa Rica";
    };
  }, [query]);

  // Keep state in sync when the user arrives from the header with a new `?q=`.
  useEffect(() => {
    const next = readParams();
    setDraft(next.q);
    setQuery(next.q);
    setFilter(next.section);
    setPage(1);
  }, [location]);

  // Debounce typing so we do not fire a query on every keystroke.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setQuery(draft);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(handle);
  }, [draft]);

  const input = useMemo(
    () => ({
      query,
      section: filter === ALL ? undefined : (filter as SectionKey),
      page,
      pageSize: PAGE_SIZE,
    }),
    [query, filter, page]
  );

  const { data, isLoading, isFetching } = trpc.site.search.useQuery(input, {
    enabled: query.trim().length >= 2,
  });

  const items = (data?.items ?? []) as PublicArticle[];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const counts = data?.countsBySection ?? {};
  const tooShort = query.trim().length > 0 && query.trim().length < 2;
  const idle = query.trim().length === 0;

  const changeFilter = (value: string) => {
    setFilter(value);
    setPage(1);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setQuery(draft);
    setPage(1);
    const params = new URLSearchParams();
    if (draft.trim()) params.set("q", draft.trim());
    if (filter !== ALL) params.set("seccion", filter);
    navigate(`/buscar${params.toString() ? `?${params.toString()}` : ""}`, {
      replace: true,
    });
  };

  return (
    <PublicLayout>
      <div className="container">
        <AdSlot placement="top" className="mt-4" />

        <div className="border-b-2 border-foreground py-6">
          <nav className="mb-2 text-xs text-muted-foreground">
            <Link href="/" className="hover:text-foreground">
              Portada
            </Link>
            <span className="mx-1.5">/</span>
            <span>Buscar</span>
          </nav>
          <h1 className="flex items-center gap-3 font-serif text-3xl font-bold leading-tight md:text-[2.7rem]">
            <SearchIcon className="hidden h-7 w-7 text-primary sm:block" />
            Buscar noticias
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Busque por titular, entradilla o contenido de la nota. Puede acotar
            los resultados a una sección; el archivo histórico también se
            incluye en la búsqueda.
          </p>

          <form onSubmit={submit} className="mt-5 flex max-w-2xl gap-2">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={draft}
                onChange={event => setDraft(event.target.value)}
                placeholder="Ej.: puertos, elecciones, selección nacional"
                aria-label="Buscar noticias"
                className="h-11 pl-9 pr-9 text-base" />
              {draft && (
                <button
                  type="button"
                  onClick={() => setDraft("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground transition-colors hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Button type="submit" className="h-11 px-5">
              Buscar
            </Button>
          </form>

          {!idle && !tooShort && (
            <p className="mt-3 text-xs uppercase tracking-wide text-muted-foreground/80">
              {isLoading || isFetching
                ? "Buscando..."
                : `${total} ${total === 1 ? "resultado" : "resultados"} para "${query.trim()}"`}
            </p>
          )}
        </div>

        {/* Section filters, with per-section match counts */}
        {!idle && !tooShort && (
          <div className="flex flex-wrap gap-2 border-b border-border py-4">
            <button
              type="button"
              onClick={() => changeFilter(ALL)}
              className={cn(
                "kicker border px-3 py-1.5 transition-colors",
                filter === ALL
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}>
              Todas ({Object.values(counts).reduce((sum, n) => sum + n, 0)})
            </button>
            {SECTION_LIST.map(section => {
              const count = counts[section.slug] ?? 0;
              return (
                <button
                  key={section.slug}
                  type="button"
                  disabled={count === 0}
                  onClick={() => changeFilter(section.slug)}
                  className={cn(
                    "kicker border px-3 py-1.5 transition-colors",
                    filter === section.slug
                      ? "border-foreground bg-foreground text-background"
                      : count === 0
                        ? "border-border/60 text-muted-foreground/40"
                        : "border-border text-muted-foreground hover:text-foreground"
                  )}>
                  {section.label} ({count})
                </button>
              );
            })}
          </div>
        )}

        {idle ? (
          <div className="my-10 border border-dashed border-border px-6 py-16 text-center">
            <h2 className="font-serif text-xl font-bold">
              Escriba lo que desea encontrar
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Puede buscar por titular, tema, institución o lugar.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SECTION_LIST.map(section => (
                <Link
                  key={section.slug}
                  href={`/seccion/${section.slug}`}
                  className="kicker border border-border px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground">
                  {section.label}
                </Link>
              ))}
            </div>
          </div>
        ) : tooShort ? (
          <div className="my-10 border border-dashed border-border px-6 py-16 text-center">
            <h2 className="font-serif text-xl font-bold">
              Escriba al menos dos letras
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Una sola letra devuelve demasiadas notas para ser útil.
            </p>
          </div>
        ) : isLoading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <div className="my-10 border border-dashed border-border px-6 py-16 text-center">
            <h2 className="font-serif text-xl font-bold">
              No encontramos notas para "{query.trim()}"
              {filter === ALL
                ? ""
                : ` en ${SECTIONS[filter as SectionKey]?.label ?? filter}`}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Pruebe con menos palabras o revise la ortografía. También puede
              consultar el archivo de notas pasadas.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
              {filter !== ALL && (
                <button
                  type="button"
                  onClick={() => changeFilter(ALL)}
                  className="border-b-2 border-primary pb-0.5 text-sm font-semibold hover:text-primary">
                  Buscar en todas las secciones
                </button>
              )}
              <Link
                href="/archivo"
                className="border-b-2 border-primary pb-0.5 text-sm font-semibold hover:text-primary">
                Ver noticias pasadas
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-10 py-7 lg:grid-cols-[2.45fr_1fr]">
            <div>
              <ul className="divide-y divide-border">
                {items.map(article => (
                  <li key={article.id} className="py-5">
                    <article className="flex items-start gap-4">
                      <div className="flex-1">
                        <SectionTag section={article.section} />
                        <Link href={`/noticia/${article.slug}`}>
                          <h3 className="headline-link mt-1 font-serif text-[1.2rem] font-bold leading-snug md:text-[1.35rem]">
                            <Highlight text={article.title} term={query} />
                          </h3>
                        </Link>
                        <p className="mt-1.5 text-[0.88rem] leading-relaxed text-muted-foreground">
                          <Highlight
                            text={
                              article.description.length > 200
                                ? `${article.description.slice(0, 200)}...`
                                : article.description
                            }
                            term={query} />
                        </p>
                        <p className="mt-2 text-[0.66rem] uppercase tracking-[0.12em] text-muted-foreground/75">
                          {relativeTime(article.publishedAt)} &middot;{" "}
                          {readingMinutes(article.body)} min de lectura
                        </p>
                      </div>
                      {article.imageUrl && (
                        <Link
                          href={`/noticia/${article.slug}`}
                          className="hidden w-32 shrink-0 overflow-hidden sm:block md:w-40">
                          <img
                            src={article.imageUrl}
                            alt={article.title}
                            loading="lazy"
                            className="aspect-[4/3] w-full object-cover transition-transform duration-500 hover:scale-105" />
                        </Link>
                      )}
                    </article>
                  </li>
                ))}
              </ul>

              {totalPages > 1 && (
                <div className="mt-6 flex items-center justify-between border-t border-border pt-5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage(value => Math.max(1, value - 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}>
                    <ChevronLeft />
                    Anterior
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Página {page} de {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => {
                      setPage(value => value + 1);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}>
                    Siguiente
                    <ChevronRight />
                  </Button>
                </div>
              )}
            </div>

            <aside className="space-y-8 lg:border-l lg:border-border lg:pl-6">
              <AdSlot placement="sidebar" />
              <div>
                <h2 className="section-rule pb-2 pt-1 font-serif text-lg font-bold">
                  Secciones
                </h2>
                <ul className="divide-y divide-border">
                  {SECTION_LIST.map(section => (
                    <li key={section.slug}>
                      <Link
                        href={`/seccion/${section.slug}`}
                        className="block py-2.5 text-sm font-medium transition-colors hover:text-primary">
                        {section.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
