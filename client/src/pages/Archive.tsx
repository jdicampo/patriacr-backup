import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { SECTIONS, SECTION_LIST, type SectionKey } from "@shared/sections";
import { Archive as ArchiveIcon, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { AdSlot } from "@/components/AdSlot";
import { SectionTag, type PublicArticle } from "@/components/ArticleCards";
import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import { formatArticleDate, formatArticleDateTime } from "@/lib/site";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";

const PAGE_SIZE = 24;
const ALL = "todas";

/** Groups the archive rows by their publication day, preserving order. */
const groupByDay = (items: PublicArticle[]) => {
  const groups: { key: string; label: string; items: PublicArticle[] }[] = [];
  for (const item of items) {
    const stamp = new Date(item.publishedAt);
    const key = Number.isNaN(stamp.getTime())
      ? "sin-fecha"
      : stamp.toISOString().slice(0, 10);
    const label = Number.isNaN(stamp.getTime())
      ? "Sin fecha"
      : formatArticleDate(stamp);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, label, items: [item] });
  }
  return groups;
};

export default function Archive() {
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<string>(ALL);

  useEffect(() => {
    document.title = "Noticias Pasadas | PatriaCR";
    return () => {
      document.title = "PatriaCR | Noticias de Costa Rica";
    };
  }, []);

  const input = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      ...(filter === ALL ? {} : { section: filter as SectionKey }),
    }),
    [page, filter]
  );

  const { data, isLoading } = trpc.site.archive.useQuery(input, {
    refetchOnWindowFocus: false,
  });

  const items = (data?.items ?? []) as PublicArticle[];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const groups = groupByDay(items);

  const changeFilter = (value: string) => {
    setFilter(value);
    setPage(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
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
            <span>Noticias Pasadas</span>
          </nav>
          <h1 className="flex items-center gap-3 font-serif text-3xl font-bold leading-tight md:text-[2.7rem]">
            <ArchiveIcon className="hidden h-7 w-7 text-primary sm:block" />
            Noticias Pasadas
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Archivo histórico de PatriaCR. Las notas salen de la portada y de las
            secciones cuando cumplen su vigencia, pero nunca se eliminan: aquí
            quedan disponibles ordenadas por fecha de publicación.
          </p>
          <p className="mt-2 text-xs uppercase tracking-wide text-muted-foreground/80">
            {total} {total === 1 ? "nota archivada" : "notas archivadas"}
            {data?.expiryDays
              ? ` · Vigencia en secciones: ${data.expiryDays} ${
                  data.expiryDays === 1 ? "día" : "días"
                }`
              : ""}
          </p>
        </div>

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
            Todas
          </button>
          {SECTION_LIST.map(section => (
            <button
              key={section.slug}
              type="button"
              onClick={() => changeFilter(section.slug)}
              className={cn(
                "kicker border px-3 py-1.5 transition-colors",
                filter === section.slug
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}>
              {section.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <div className="my-10 border border-dashed border-border px-6 py-16 text-center">
            <h2 className="font-serif text-xl font-bold">
              Todavía no hay notas archivadas
              {filter === ALL
                ? ""
                : ` en ${SECTIONS[filter as SectionKey]?.label ?? filter}`}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Las notas aparecen en este archivo cuando terminan su vigencia en
              las secciones.
            </p>
            <Link
              href="/"
              className="mt-5 inline-block border-b-2 border-primary pb-0.5 text-sm font-semibold hover:text-primary">
              Volver a la portada
            </Link>
          </div>
        ) : (
          <div className="grid gap-10 py-7 lg:grid-cols-[2.45fr_1fr]">
            <div className="space-y-9">
              {groups.map(group => (
                <section key={group.key}>
                  <h2 className="section-rule pb-2 pt-1 font-serif text-lg font-bold capitalize">
                    {group.label}
                  </h2>
                  <ul className="divide-y divide-border">
                    {group.items.map(article => (
                      <li
                        key={article.id}
                        className="flex items-start gap-4 py-4">
                        <div className="flex-1">
                          <SectionTag section={article.section} />
                          <Link href={`/noticia/${article.slug}`}>
                            <h3 className="headline-link mt-1 font-serif text-[1.1rem] font-bold leading-snug">
                              {article.title}
                            </h3>
                          </Link>
                          <p className="mt-1.5 text-[0.85rem] leading-relaxed text-muted-foreground">
                            {article.description.length > 160
                              ? `${article.description.slice(0, 160)}...`
                              : article.description}
                          </p>
                          <p className="mt-1.5 text-[0.7rem] uppercase tracking-wide text-muted-foreground/80">
                            {formatArticleDateTime(article.publishedAt)}
                          </p>
                        </div>
                        {article.imageUrl && (
                          <Link
                            href={`/noticia/${article.slug}`}
                            className="w-24 shrink-0 sm:w-32">
                            <div className="aspect-[4/3] overflow-hidden bg-muted">
                              <img
                                src={article.imageUrl}
                                alt={article.title}
                                loading="lazy"
                                className="h-full w-full object-cover" />
                            </div>
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border pt-5">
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
              <AdSlot placement="sidebar" />
            </aside>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
