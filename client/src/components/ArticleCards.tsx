import { Link } from "wouter";
import { SECTIONS, type SectionKey } from "@shared/sections";
import { relativeTime } from "@/lib/site";
import { cn } from "@/lib/utils";

export type PublicArticle = {
  id: number;
  slug: string;
  title: string;
  description: string;
  body: string;
  imageUrl: string | null;
  section: SectionKey;
  author: string | null;
  tags: string[];
  sourceName?: string | null;
  views: number;
  publishedAt: Date | string;
};

const sectionMeta = (section: SectionKey) =>
  SECTIONS[section] ?? {
    label: section,
    slug: section,
    accent: "var(--brand-red)",
  };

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
}: {
  article: PublicArticle;
  ratio?: string;
  className?: string;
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
  return (
    <div className={cn("overflow-hidden bg-muted", ratio, className)}>
      <img
        src={article.imageUrl}
        alt={article.title}
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]" />
    </div>
  );
}

/** Full-width opening story of the homepage. */
export function LeadArticle({ article }: { article: PublicArticle }) {
  return (
    <article>
      <Link href={`/noticia/${article.slug}`} className="block">
        <Thumb article={article} ratio="aspect-[16/8]" />
      </Link>
      <div className="mt-4 grid gap-x-8 gap-y-2 md:grid-cols-[1.5fr_1fr] md:items-start">
        <div>
          <SectionTag section={article.section} className="mb-1.5" />
          <Link href={`/noticia/${article.slug}`}>
            <h2 className="headline-link font-serif text-[1.65rem] font-bold leading-[1.15] sm:text-[2rem] lg:text-[2.3rem]">
              {article.title}
            </h2>
          </Link>
        </div>
        <div className="md:border-l md:border-border md:pl-6">
          <p className="text-[0.95rem] leading-relaxed text-muted-foreground">
            {article.description}
          </p>
          <p className="mt-2.5 text-[0.7rem] uppercase tracking-wide text-muted-foreground/80">
            {article.author} &middot; {relativeTime(article.publishedAt)}
          </p>
        </div>
      </div>
    </article>
  );
}

/** Medium card with image on top — used for the secondary grid. */
export function StackedArticle({
  article,
  size = "md",
}: {
  article: PublicArticle;
  size?: "sm" | "md";
}) {
  return (
    <article className="group">
      <Link href={`/noticia/${article.slug}`} className="block">
        <Thumb article={article} />
      </Link>
      <SectionTag section={article.section} className="mt-2.5" />
      <Link href={`/noticia/${article.slug}`}>
        <h3
          className={cn(
            "headline-link mt-1 font-serif font-bold leading-snug",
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
    </article>
  );
}

/** Horizontal card with a small thumbnail on the right. */
export function RowArticle({
  article,
  showImage = true,
}: {
  article: PublicArticle;
  showImage?: boolean;
}) {
  return (
    <article className="flex gap-3 border-b border-border pb-4 last:border-0 last:pb-0">
      <div className="flex-1">
        <SectionTag section={article.section} />
        <Link href={`/noticia/${article.slug}`}>
          <h3 className="headline-link mt-1 font-serif text-[1.05rem] font-bold leading-snug">
            {article.title}
          </h3>
        </Link>
        <p className="mt-1 text-xs text-muted-foreground">
          {relativeTime(article.publishedAt)}
        </p>
      </div>
      {showImage && (
        <Link href={`/noticia/${article.slug}`} className="w-24 shrink-0 sm:w-28">
          <Thumb article={article} ratio="aspect-[4/3]" />
        </Link>
      )}
    </article>
  );
}

/** Text-only entry for the "Lo último" rail. */
export function TickerArticle({
  article,
  index,
}: {
  article: PublicArticle;
  index?: number;
}) {
  return (
    <article className="border-b border-border py-3 last:border-0">
      <div className="flex gap-3">
        {index !== undefined && (
          <span className="font-serif text-lg font-bold leading-none text-primary/70">
            {String(index + 1).padStart(2, "0")}
          </span>
        )}
        <div>
          <Link href={`/noticia/${article.slug}`}>
            <h3 className="headline-link font-serif text-[0.98rem] font-semibold leading-snug">
              {article.title}
            </h3>
          </Link>
          <p className="mt-1 text-[0.7rem] uppercase tracking-wide text-muted-foreground">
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
