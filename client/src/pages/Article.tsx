import { useEffect } from "react";
import { Link, useParams } from "wouter";
import { SECTIONS, type SectionKey } from "@shared/sections";
import { Loader2 } from "lucide-react";
import { Streamdown } from "streamdown";
import { AdSlot } from "@/components/AdSlot";
import {
  RowArticle,
  SectionHeading,
  SectionTag,
  StackedArticle,
  TickerArticle,
  type PublicArticle,
} from "@/components/ArticleCards";
import { PromoBlock } from "@/components/PromoBlock";
import { PublicLayout } from "@/components/PublicLayout";
import { SocialLinks } from "@/components/SocialLinks";
import NotFound from "@/pages/NotFound";
import { formatArticleDateTime, readingMinutes } from "@/lib/site";
import { trpc } from "@/lib/trpc";

/** Paragraphs that must precede and follow the in-article unit. */
const MIN_BEFORE_AD = 3;
const MIN_AFTER_AD = 2;

/**
 * Splits a story so the fluid in-article unit can sit between paragraphs.
 *
 * The unit is designed to be read as a pause inside the text, not as a footer,
 * so it goes after the opening paragraphs — once the reader is committed — with
 * enough story left below that the page does not end on an ad. Anything too
 * short to satisfy both margins renders whole and takes no ad, since breaking a
 * four-paragraph brief would leave the ad dominating it.
 *
 * Returns `null` when the story should not be split.
 */
function splitBodyForAd(body: string): [string, string] | null {
  const paragraphs = body.split(/\n{2,}/).filter(part => part.trim() !== "");
  if (paragraphs.length < MIN_BEFORE_AD + MIN_AFTER_AD) return null;
  return [
    paragraphs.slice(0, MIN_BEFORE_AD).join("\n\n"),
    paragraphs.slice(MIN_BEFORE_AD).join("\n\n"),
  ];
}

export default function Article() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug ?? "";

  const { data, isLoading, isError } = trpc.site.article.useQuery(
    { slug },
    { enabled: Boolean(slug), retry: false, refetchOnWindowFocus: false }
  );

  const { data: home } = trpc.site.homepage.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [slug]);

  useEffect(() => {
    if (data?.article) {
      document.title = `${data.article.title} | PatriaCR`;
    }
    return () => {
      document.title = "PatriaCR | Noticias de Costa Rica";
    };
  }, [data?.article]);

  if (isLoading) {
    return (
      <PublicLayout>
        <div className="container flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </PublicLayout>
    );
  }

  if (isError || !data?.article) return <NotFound />;

  const article = data.article as PublicArticle;
  const related = (data.related ?? []) as PublicArticle[];
  const meta = SECTIONS[article.section as SectionKey];
  const shareUrl =
    typeof window !== "undefined" ? window.location.href : "";
  const bodyParts = splitBodyForAd(article.body);

  return (
    <PublicLayout>
      <div className="container">
        <AdSlot placement="top" className="mt-4" />

        <div className="grid gap-10 py-7 lg:grid-cols-[2.35fr_1fr]">
          <article>
            <nav className="mb-3 text-xs text-muted-foreground">
              <Link href="/" className="hover:text-foreground">
                Portada
              </Link>
              <span className="mx-1.5">/</span>
              <Link
                href={`/seccion/${meta?.slug ?? article.section}`}
                className="hover:text-foreground">
                {meta?.label ?? article.section}
              </Link>
            </nav>

            <SectionTag section={article.section} />
            <h1 className="mt-2 font-serif text-3xl font-bold leading-[1.13] md:text-[2.9rem]">
              {article.title}
            </h1>
            <p className="mt-4 font-serif text-lg leading-relaxed text-muted-foreground md:text-xl">
              {article.description}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                <p className="font-semibold text-foreground">
                  {article.author ?? "Redacción PatriaCR"}
                </p>
                <p className="mt-0.5">
                  {formatArticleDateTime(article.publishedAt)} &middot;{" "}
                  {readingMinutes(article.body)} min de lectura
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="kicker text-muted-foreground">Compartir</span>
                <SocialLinks size="sm" variant="outline" />
              </div>
            </div>

            {article.imageUrl && (
              <figure className="mt-6">
                <img
                  src={article.imageUrl}
                  alt={article.title}
                  className="w-full bg-muted object-cover" />
                <figcaption className="mt-2 border-l-2 border-border pl-3 text-xs text-muted-foreground">
                  {article.imageSource === "free-photo" ? (
                    <>
                      Foto: {article.imageCredit ?? "autor no indicado"}
                      {article.imageLicense ? ` (${article.imageLicense})` : ""}
                    </>
                  ) : (
                    <>
                      Imagen creada por patriacr.com con fines ilustrativos.
                    </>
                  )}
                </figcaption>
              </figure>
            )}

            {article.videoUrl && (
              <figure className="mt-6">
                <video
                  src={article.videoUrl}
                  controls
                  preload="metadata"
                  className="w-full bg-black"
                />
                <figcaption className="mt-2 border-l-2 border-border pl-3 text-xs text-muted-foreground">
                  Video aportado a la redaccion de PatriaCR.
                </figcaption>
              </figure>
            )}

            {/*
              The in-article unit is fluid and designed to sit between
              paragraphs, so the body is split and the ad dropped at the seam
              rather than parked after the story. Short pieces render whole:
              interrupting three paragraphs would read as an ad with a story
              attached.
            */}
            {bodyParts ? (
              <>
                <div className="article-prose mt-7">
                  <Streamdown>{bodyParts[0]}</Streamdown>
                </div>
                <AdSlot placement="in-content" className="my-7" />
                <div className="article-prose">
                  <Streamdown>{bodyParts[1]}</Streamdown>
                </div>
              </>
            ) : (
              <div className="article-prose mt-7">
                <Streamdown>{article.body}</Streamdown>
              </div>
            )}

            {article.sourceName ? (
              <div className="mt-6 border-l-2 border-border bg-muted/30 px-4 py-3">
                <p className="text-[0.72rem] leading-relaxed text-muted-foreground">
                  Esta nota se elaboro a partir de una publicacion de{" "}
                  <span className="font-semibold text-foreground">
                    {article.sourceName}
                  </span>
                  .
                </p>
              </div>
            ) : null}

            {article.tags.length > 0 && (
              <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-border pt-5">
                <span className="kicker text-muted-foreground">Temas</span>
                {article.tags.map(tag => (
                  <span
                    key={tag}
                    className="border border-border px-2 py-0.5 text-xs text-muted-foreground">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/30 px-4 py-4">
              <div>
                <p className="font-serif text-lg font-bold">
                  Siga a PatriaCR en sus redes
                </p>
                <p className="text-sm text-muted-foreground">
                  WhatsApp, Facebook e Instagram con los titulares del dia.
                </p>
              </div>
              <SocialLinks size="lg" variant="solid" />
            </div>

            <AdSlot placement="home-mid" className="mt-7" />

            {related.length > 0 && (
              <section className="mt-10">
                <SectionHeading
                  title={`Más de ${meta?.label ?? "PatriaCR"}`}
                  href={`/seccion/${meta?.slug ?? article.section}`} />
                <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
                  {related.map(item => (
                    <StackedArticle key={item.id} article={item} size="sm" />
                  ))}
                </div>
              </section>
            )}

            <div className="mt-10">
              <PromoBlock />
            </div>
          </article>

          <aside className="space-y-8 lg:border-l lg:border-border lg:pl-6">
            <AdSlot placement="sidebar" />
            <div>
              <h2 className="section-rule pb-2 pt-1 font-serif text-lg font-bold">
                Lo último
              </h2>
              <div className="mt-1">
                {((home?.latest ?? []) as PublicArticle[])
                  .filter(item => item.id !== article.id)
                  .slice(0, 6)
                  .map((item, index) => (
                    <TickerArticle key={item.id} article={item} index={index} />
                  ))}
              </div>
            </div>
            <div>
              <h2 className="section-rule pb-2 pt-1 font-serif text-lg font-bold">
                Las mas leidas
              </h2>
              <div className="mt-2 space-y-4">
                {((home?.trending ?? []) as PublicArticle[])
                  .filter(item => item.id !== article.id)
                  .slice(0, 4)
                  .map(item => (
                    <RowArticle key={item.id} article={item} showImage={false} />
                  ))}
              </div>
            </div>
            <AdSlot placement="sidebar" />
          </aside>
        </div>
      </div>
    </PublicLayout>
  );
}
