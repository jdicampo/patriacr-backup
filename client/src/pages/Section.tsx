import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { SECTIONS, SECTION_KEYS, type SectionKey } from "@shared/sections";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { AdSlot } from "@/components/AdSlot";
import {
  LeadArticle,
  RowArticle,
  SectionHeading,
  StackedArticle,
  TickerArticle,
  type PublicArticle,
} from "@/components/ArticleCards";
import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import NotFound from "@/pages/NotFound";
import { trpc } from "@/lib/trpc";

const PAGE_SIZE = 12;

export default function Section() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug as SectionKey;
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
    window.scrollTo({ top: 0 });
  }, [slug]);

  const valid = SECTION_KEYS.includes(slug);

  const { data, isLoading } = trpc.site.section.useQuery(
    { section: slug, page, pageSize: PAGE_SIZE },
    { enabled: valid, refetchOnWindowFocus: false }
  );

  const { data: home } = trpc.site.homepage.useQuery(undefined, {
    enabled: valid,
    refetchOnWindowFocus: false,
  });

  if (!valid) return <NotFound />;

  const meta = SECTIONS[slug];
  const items = (data?.items ?? []) as PublicArticle[];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const [lead, ...rest] = items;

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
            <span style={{ color: meta.accent }}>{meta.label}</span>
          </nav>
          <h1
            className="font-serif text-3xl font-bold md:text-[2.7rem]"
            style={{ color: meta.accent }}>
            {meta.label}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            {meta.tagline}
          </p>
          <p className="mt-2 text-xs uppercase tracking-wide text-muted-foreground/80">
            {total} {total === 1 ? "nota públicada" : "notas públicadas"}
            {meta.scope === "global"
              ? " · Cobertura internacional"
              : " · Cobertura de Costa Rica"}
          </p>
        </div>

        {isLoading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <div className="border border-dashed border-border px-6 py-16 text-center">
            <h2 className="font-serif text-xl font-bold">
              Todavía no hay notas en {meta.label}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              La redacción públicara contenido de esta sección muy pronto.
            </p>
            <Link
              href="/"
              className="mt-5 inline-block border-b-2 border-primary pb-0.5 text-sm font-semibold hover:text-primary">
              Volver a la portada
            </Link>
          </div>
        ) : (
          <div className="grid gap-10 py-7 lg:grid-cols-[2.45fr_1fr]">
            <div>
              {page === 1 && lead && (
                <div className="border-b border-border pb-7">
                  <LeadArticle article={lead} />
                </div>
              )}

              <div className="grid gap-x-6 gap-y-7 pt-7 sm:grid-cols-2 lg:grid-cols-3">
                {(page === 1 ? rest : items).slice(0, 6).map(article => (
                  <StackedArticle key={article.id} article={article} size="sm" />
                ))}
              </div>

              {(page === 1 ? rest : items).length > 6 && (
                <>
                  <AdSlot placement="in-content" className="my-7" />
                  <div className="space-y-4">
                    {(page === 1 ? rest : items).slice(6).map(article => (
                      <RowArticle key={article.id} article={article} />
                    ))}
                  </div>
                </>
              )}

              {totalPages > 1 && (
                <div className="mt-9 flex items-center justify-between border-t border-border pt-5">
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
                  Lo último en PatriaCR
                </h2>
                <div className="mt-1">
                  {((home?.latest ?? []) as PublicArticle[])
                    .slice(0, 6)
                    .map((article, index) => (
                      <TickerArticle
                        key={article.id}
                        article={article}
                        index={index} />
                    ))}
                </div>
              </div>
              <div>
                <SectionHeading title="Otras secciones" />
                <ul className="divide-y divide-border">
                  {Object.values(SECTIONS)
                    .filter(item => item.slug !== slug)
                    .map(item => (
                      <li key={item.slug}>
                        <Link
                          href={`/seccion/${item.slug}`}
                          className="block py-2.5 text-sm font-medium transition-colors hover:text-primary">
                          {item.label}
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

