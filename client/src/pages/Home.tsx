import { SECTIONS, SECTION_LIST, type SectionKey } from "@shared/sections";
import { Loader2 } from "lucide-react";
import { AdSlot } from "@/components/AdSlot";
import {
  LeadArticle,
  RowArticle,
  SectionHeading,
  StackedArticle,
  TickerArticle,
  type PublicArticle,
} from "@/components/ArticleCards";
import { PromoBlock } from "@/components/PromoBlock";
import { DeferredBelowFold } from "@/components/DeferredBelowFold";
import { PublicLayout } from "@/components/PublicLayout";
import { trpc } from "@/lib/trpc";

/** Sections rendered as full blocks, in editorial priority order. */
const BLOCK_ORDER: SectionKey[] = [
  "nacionales",
  "sucesos",
  "politica",
  "deportes",
  "internacionales",
  "negocios",
  "tecnologia",
  "entretenimiento",
];

function EmptyState() {
  return (
    <div className="border border-dashed border-border px-6 py-16 text-center">
      <h2 className="font-serif text-2xl font-bold">
        La portada se esta preparando
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Aún no hay notas públicadas. Ingrese al panel de redacción para generar
        la primera tanda de noticias o públicar una nota manualmente.
      </p>
      <a
        href="/dashboard"
        className="mt-5 inline-block border-b-2 border-primary pb-0.5 text-sm font-semibold hover:text-primary">
        Ir al panel de redacción
      </a>
    </div>
  );
}

export default function Home() {
  const { data, isLoading } = trpc.site.homepage.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  if (isLoading) {
    return (
      <PublicLayout>
        <div className="container flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </PublicLayout>
    );
  }

  const lead = data?.lead ?? null;
  const secondary = data?.secondary ?? [];
  const spotlight = data?.spotlight ?? [];
  const latest = data?.latest ?? [];
  const trending = data?.trending ?? [];
  const bySection = (data?.bySection ?? {}) as Partial<
    Record<SectionKey, PublicArticle[]>
  >;

  if (!lead) {
    return (
      <PublicLayout>
        <div className="container py-12">
          <EmptyState />
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="container">
        <AdSlot placement="top" className="mt-4" />

        {/* Opening block: lead story + companion column of top stories */}
        <section className="grid items-start gap-8 border-b border-border py-7 lg:grid-cols-[2.45fr_1fr]">
          <div className="space-y-7">
            <LeadArticle article={lead as PublicArticle} />

            {secondary.length > 0 && (
              <div className="grid gap-6 border-t border-border pt-6 sm:grid-cols-2 lg:grid-cols-3">
                {secondary.slice(0, 3).map(article => (
                  <StackedArticle
                    key={article.id}
                    article={article as PublicArticle}
                    size="sm" />
                ))}
              </div>
            )}
          </div>

          {/* Companion column: remaining top stories as compact rows */}
          <aside className="lg:border-l lg:border-border lg:pl-6">
            <h2 className="section-rule pb-2 pt-1 font-serif text-lg font-bold">
              Tambien hoy
            </h2>
            <div className="mt-1">
              {(secondary.length > 3
                ? secondary.slice(3)
                : latest.slice(0, 4)
              ).map(article => (
                <RowArticle
                  key={article.id}
                  article={article as PublicArticle} />
              ))}
            </div>
            <AdSlot placement="sidebar" className="mt-5" />
          </aside>
        </section>

        <DeferredBelowFold minHeight={620}>
          {/* Partner block */}
          <div className="py-8">
            <PromoBlock />
          </div>

          {/* Spotlight grid */}
          {spotlight.length > 0 && (
            <section className="pb-9">
              <SectionHeading title="Destacadas de la redacción" />
              <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
                {spotlight.slice(0, 4).map(article => (
                  <StackedArticle
                    key={article.id}
                    article={article as PublicArticle} />
                ))}
              </div>
              {spotlight.length > 4 && (
                <>
                  <AdSlot placement="home-mid" className="my-7" />
                  <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
                    {spotlight.slice(4, 8).map(article => (
                      <StackedArticle
                        key={article.id}
                        article={article as PublicArticle}
                        size="sm" />
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
        </DeferredBelowFold>

        {/* Section blocks with a sticky sidebar */}
        <DeferredBelowFold minHeight={880}>
        <div className="grid gap-10 border-t border-border pt-8 lg:grid-cols-[2.45fr_1fr]">
          <div className="space-y-10">
            {BLOCK_ORDER.map((key, index) => {
              const items = bySection[key] ?? [];
              if (items.length === 0) return null;
              const meta = SECTIONS[key];
              const [first, ...rest] = items;
              return (
                <div key={key}>
                  <SectionHeading
                    title={meta.label}
                    href={`/seccion/${meta.slug}`}
                    description={meta.tagline} />
                  <div className="grid gap-6 md:grid-cols-[1.3fr_1fr]">
                    <StackedArticle article={first as PublicArticle} />
                    <div className="space-y-4">
                      {rest.slice(0, 3).map(article => (
                        <RowArticle
                          key={article.id}
                          article={article as PublicArticle} />
                      ))}
                    </div>
                  </div>
                  {index === 2 && <AdSlot placement="home-mid" className="mt-8" />}
                </div>
              );
            })}
          </div>

          <aside className="space-y-8 lg:border-l lg:border-border lg:pl-6">
            <div>
              <h2 className="section-rule pb-2 pt-1 font-serif text-lg font-bold">
                Las mas leidas
              </h2>
              <div className="mt-1">
                {(trending.length > 0 ? trending : latest.slice(0, 5)).map(
                  (article, index) => (
                    <TickerArticle
                      key={article.id}
                      article={article as PublicArticle}
                      index={index} />
                  )
                )}
              </div>
            </div>

            <AdSlot placement="sidebar" />

            <div>
              <h2 className="section-rule pb-2 pt-1 font-serif text-lg font-bold">
                Secciones
              </h2>
              <ul className="mt-2 divide-y divide-border">
                {SECTION_LIST.map(section => (
                  <li key={section.slug}>
                    <a
                      href={`/seccion/${section.slug}`}
                      className="flex items-center justify-between py-2.5 text-sm font-medium transition-colors hover:text-primary">
                      {section.label}
                      <span className="text-xs text-muted-foreground">
                        {(bySection[section.slug] ?? []).length > 0
                          ? "Al dia"
                          : "Proximamente"}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>

        </DeferredBelowFold>

        {/* "Lo último" now closes the homepage, after every section block */}
        <DeferredBelowFold minHeight={400}>
        {latest.length > 0 && (
          <section className="border-t border-border pt-8">
            <SectionHeading
              title="Lo último"
              description="Las notas más recientes de la redacción, en orden de publicación." />
            <div className="grid gap-x-8 gap-y-0 sm:grid-cols-2 lg:grid-cols-3">
              {latest.slice(0, 9).map((article, index) => (
                <TickerArticle
                  key={article.id}
                  article={article as PublicArticle}
                  index={index} />
              ))}
            </div>
          </section>
        )}

        <AdSlot placement="top" className="my-9" label="Publicidad" />
        </DeferredBelowFold>
      </div>
    </PublicLayout>
  );
}
