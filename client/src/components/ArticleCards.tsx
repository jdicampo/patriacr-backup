import { Link } from "wouter";
import { SECTIONS, type SectionKey } from "@shared/sections";
import { readingMinutes, relativeTime } from "@/lib/site";
import { cn } from "@/lib/utils";

export type PublicArticle = {
  id: number;
  slug: string;
  title: string;
  description: string;
  body: string;
  readingMinutes?: number;
  imageUrl: string | null;
  imageHeroUrl?: string | null;
  imageMobileUrl?: string | null;
  imageCardUrl?: string | null;
  videoUrl?: string | null;
  section: SectionKey;
  author: string | null;
  tags: string[];
  sourceName?: string | null;
  imageSource?: string | null;
  imageCredit?: string | null;
  imageLicense?: string | null;
  views: number;
  publishedAt: Date | string;
};

const sectionMeta = (section: SectionKey) =>
  SECTIONS[section] ?? {
    label: section,
    slug: section,
    accent: "var(--brand-red)",
  };

const articleMinutes = (article: PublicArticle) =>
  article.readingMinutes ?? readingMinutes(article.body);

/** Solid colored chip carrying the section name. Reads louder than plain text. */
export function SectionChip({
  section,
  className,
}: {
  section: SectionKey;
  className?: string;
}) {
  const meta = sectionMeta(section);
  return (
    <Link
      href={`/seccion/${meta.slug}`}
      className={cn("section-chip transition-opacity hover:opacity-85", className)}
      style={{ "--chip-accent": meta.accent } as React.CSSProperties}>
      {meta.label}
    </Link>
  );
}

/** Small uppercase section tag used above every headline. */
export function SectionTag({
  section,
  className,
}: {
  section: SectionKey;
  className?: string;
}) {
  const meta = sectionMeta(section);
  return (
    <Link
      href={`/seccion/${meta.slug}`}
      className={cn("kicker inline-block transition-opacity hover:opacity-70", className)}
      style={{ color: meta.accent }}>
      {meta.label}
    </Link>
  );
}

function Thumb({
  article,
  ratio = "aspect-[16/9]",
  className,
  variant = "card",
}: {
  article: PublicArticle;
  ratio?: string;
  className?: string;
  variant?: "hero" | "card";
}) {
  if (!article.imageUrl) {
    const meta = sectionMeta(article.section);
    return (
      <div
        className={cn(
          "relative flex flex-col items-center justify-center gap-1.5 overflow-hidden border-y border-border/60",
          ratio,
          className
        )}
        style={{
          background: `linear-gradient(135deg, color-mix(in oklab, ${meta.accent} 9%, var(--background)) 0%, var(--muted) 100%)`,
        }}>
        <span
          className="kicker text-[0.6rem] tracking-[0.22em]"
          style={{ color: meta.accent }}>
          {meta.label}
        </span>
        <span className="font-serif text-xl font-bold tracking-tight text-foreground/45">
          PatriaCR
        </span>
      </div>
    );
  }
  const imageSrc = variant === "card"
    ? article.imageCardUrl || article.imageUrl
    : article.imageHeroUrl || article.imageUrl;
  const mobileHeroSrc = article.imageMobileUrl || imageSrc;
  const isHero = variant === "hero";
  return (
    <div className={cn("news-card-media overflow-hidden bg-muted", ratio, className)}>
      <picture>
        {isHero && <source media="(max-width: 640px)" srcSet={mobileHeroSrc} />}
        <img
          src={imageSrc}
          alt={article.title}
          loading={isHero ? "eager" : "lazy"}
          fetchPriority={isHero ? "high" : "low"}
          decoding="async"
          sizes={isHero ? "(max-width: 640px) 100vw, 66vw" : "(max-width: 640px) 50vw, 360px"}
          className="h-full w-full object-cover" />
      </picture>
    </div>
  );
}

/**
 * Opening story. The headline is laid over the photograph with a gradient
 * scrim so the top of the homepage reads as one strong visual block instead
 * of a picture followed by loose text.
 */
export function LeadArticle({ article }: { article: PublicArticle }) {
  return (
    // Intentionally not `.news-card`: that utility is `h-full`, which makes the
    // hero stretch to the height of the tallest grid column and leaves a large
    // empty gap under the photograph.
    <article className="group relative block overflow-hidden">
      {/* The photo link and the overlaid text are siblings, never nested, so the
          section chip stays a valid standalone anchor. */}
      <Link
        href={`/noticia/${article.slug}`}
        aria-label={article.title}
        className="relative block">
        <Thumb article={article} variant="hero" ratio="aspect-[16/10] sm:aspect-[16/8]" />
      </Link>
      {/* Scrim + overlaid headline, layered above the photo link */}
      <div className="media-scrim pointer-events-none absolute inset-x-0 bottom-0 flex flex-col justify-end p-4 pt-16 sm:p-6 sm:pt-24">
        <div className="pointer-events-auto">
          <SectionChip section={article.section} className="mb-2.5" />
          <Link href={`/noticia/${article.slug}`}>
            <h2 className="headline-link font-serif text-[1.6rem] font-bold leading-[1.1] text-white drop-shadow-sm sm:text-[2.1rem] lg:text-[2.6rem]">
              {article.title}
            </h2>
          </Link>
          <p className="mt-2 hidden max-w-2xl text-[0.95rem] leading-relaxed text-white/85 sm:block">
            {article.description}
          </p>
          <p className="mt-2.5 text-[0.68rem] uppercase tracking-[0.12em] text-white/70">
            {article.author} &middot; {relativeTime(article.publishedAt)}
            {" · "}
            {articleMinutes(article)} min de lectura
          </p>
        </div>
      </div>
      {/* Description falls below the image on the narrowest screens */}
      <div className="mt-3 sm:hidden">
        <p className="text-[0.92rem] leading-relaxed text-muted-foreground">
          {article.description}
        </p>
      </div>
    </article>
  );
}

/**
 * Medium card used across the secondary and spotlight grids. Bordered surface
 * with a section-colored accent that wipes in on hover, so the grid reads as a
 * set of discrete cards rather than columns of floating text.
 */
export function StackedArticle({
  article,
  size = "md",
}: {
  article: PublicArticle;
  size?: "sm" | "md";
}) {
  const meta = sectionMeta(article.section);
  return (
    <article
      className="news-card group"
      style={{ "--card-accent": meta.accent } as React.CSSProperties}>
      <Link href={`/noticia/${article.slug}`} className="block overflow-hidden">
        <Thumb article={article} />
      </Link>
      <div className="flex flex-1 flex-col p-3.5">
        <SectionChip section={article.section} className="self-start" />
        <Link href={`/noticia/${article.slug}`}>
          <h3
            className={cn(
              "headline-link mt-2 font-serif font-bold leading-snug",
              size === "md" ? "text-xl" : "text-[1.05rem]"
            )}>
            {article.title}
          </h3>
        </Link>
        <p
          className={cn(
            "mt-1.5 leading-relaxed text-muted-foreground",
            size === "md" ? "text-sm" : "text-[0.85rem]"
          )}>
          {article.description.length > 150
            ? `${article.description.slice(0, 150)}...`
            : article.description}
        </p>
        <p className="mt-auto pt-3 text-[0.66rem] uppercase tracking-[0.12em] text-muted-foreground/75">
          {relativeTime(article.publishedAt)} &middot;{" "}
          {articleMinutes(article)} min
        </p>
      </div>
    </article>
  );
}

/**
 * Horizontal card with a small thumbnail. A section-colored rule on the left
 * edge appears on hover, tying the row back to its section without adding a
 * full border box inside already-dense section blocks.
 */
export function RowArticle({
  article,
  showImage = true,
}: {
  article: PublicArticle;
  showImage?: boolean;
}) {
  const meta = sectionMeta(article.section);
  return (
    <article
      className="group relative flex gap-3 border-b border-border py-3 pl-3 transition-colors duration-200 last:border-0 hover:bg-muted/40"
      style={{ "--card-accent": meta.accent } as React.CSSProperties}>
      {/* Accent rule that wipes down on hover */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px] origin-top scale-y-0 transition-transform duration-200 group-hover:scale-y-100"
        style={{ background: meta.accent }} />
      <div className="flex-1">
        <SectionTag section={article.section} />
        <Link href={`/noticia/${article.slug}`}>
          <h3 className="headline-link mt-1 font-serif text-[1.05rem] font-bold leading-snug">
            {article.title}
          </h3>
        </Link>
        <p className="mt-1 text-[0.7rem] uppercase tracking-[0.1em] text-muted-foreground">
          {relativeTime(article.publishedAt)} &middot;{" "}
          {articleMinutes(article)} min
        </p>
      </div>
      {showImage && (
        <Link
          href={`/noticia/${article.slug}`}
          className="news-card-media w-24 shrink-0 self-start overflow-hidden sm:w-28">
          <Thumb article={article} ratio="aspect-[4/3]" />
        </Link>
      )}
    </article>
  );
}

/** Text-only entry for the "Lo último" rail, with a colored index. */
export function TickerArticle({
  article,
  index,
}: {
  article: PublicArticle;
  index?: number;
}) {
  const meta = sectionMeta(article.section);
  return (
    <article className="group border-b border-border py-3 last:border-0">
      <div className="flex gap-3">
        {index !== undefined && (
          <span
            className="font-serif text-lg font-bold leading-none transition-opacity group-hover:opacity-100"
            style={{ color: meta.accent, opacity: 0.75 }}>
            {String(index + 1).padStart(2, "0")}
          </span>
        )}
        <div>
          <Link href={`/noticia/${article.slug}`}>
            <h3 className="headline-link font-serif text-[0.98rem] font-semibold leading-snug">
              {article.title}
            </h3>
          </Link>
          <p className="mt-1 text-[0.68rem] uppercase tracking-[0.1em] text-muted-foreground">
            {SECTIONS[article.section]?.label} &middot;{" "}
            {relativeTime(article.publishedAt)}
          </p>
        </div>
      </div>
    </article>
  );
}

/** Section heading with the signature rule above it. */
export function SectionHeading({
  title,
  href,
  description,
}: {
  title: string;
  href?: string;
  description?: string;
}) {
  return (
    <div className="section-rule mb-4 pt-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-xl font-bold md:text-[1.6rem]">
          {href ? (
            <Link href={href} className="headline-link">
              {title}
            </Link>
          ) : (
            title
          )}
        </h2>
        {href && (
          <Link
            href={href}
            className="kicker text-primary transition-opacity hover:opacity-70">
            Ver todo
          </Link>
        )}
      </div>
      {description && (
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
