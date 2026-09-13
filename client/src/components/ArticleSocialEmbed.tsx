import { ExternalLink, Facebook, Instagram } from "lucide-react";
import {
  normalizeSocialEmbedUrl,
  socialEmbedRenderMode,
  type SocialEmbedProvider,
} from "@shared/socialEmbed";

function facebookEmbedUrl(url: string) {
  const parsed = new URL(url);
  const plugin =
    parsed.hostname === "fb.watch" ||
    /\/(videos|reel|watch)\//.test(parsed.pathname) ||
    /^\/share\/[rv]\//.test(parsed.pathname)
    ? "video.php"
    : "post.php";
  const params = new URLSearchParams({
    href: url,
    show_text: "true",
    width: "500",
  });
  return `https://www.facebook.com/plugins/${plugin}?${params.toString()}`;
}

function instagramEmbedUrl(url: string) {
  const parsed = new URL(url);
  const path = parsed.pathname.replace(/\/+$/, "");
  return `https://www.instagram.com${path}/embed/captioned/`;
}

const providerLabel: Record<SocialEmbedProvider, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
};

/** A safe, optional editorial embed for a public Meta post related to the note. */
export function ArticleSocialEmbed({ url }: { url: string }) {
  const normalized = normalizeSocialEmbedUrl(url);
  if (!normalized.ok || !normalized.url || !normalized.provider) return null;

  const provider = normalized.provider;
  const renderMode = socialEmbedRenderMode(normalized.url);
  const src =
    provider === "facebook"
      ? facebookEmbedUrl(normalized.url)
      : instagramEmbedUrl(normalized.url);
  const ProviderIcon = provider === "facebook" ? Facebook : Instagram;

  return (
    <section
      className="my-10 border-y border-border py-6"
      aria-label={`Publicación relacionada de ${providerLabel[provider]}`}>
      <div className="mb-4 flex items-center gap-2">
        <ProviderIcon className="h-4 w-4 text-muted-foreground" />
        <p className="kicker text-muted-foreground">
          Publicación relacionada · {providerLabel[provider]}
        </p>
      </div>
      {renderMode === "external" ? (
        <div className="mx-auto max-w-[500px] rounded-sm border border-border bg-muted/30 px-5 py-6">
          <p className="text-sm font-medium">Video relacionado en Facebook</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Facebook requiere iniciar sesión para mostrar este video compartido dentro de la nota. Ábralo directamente en Facebook para verlo.
          </p>
        </div>
      ) : (
        <div className="mx-auto max-w-[500px] overflow-hidden rounded-sm bg-muted/30">
          <iframe
            src={src}
            title={`Publicación relacionada de ${providerLabel[provider]}`}
            loading="lazy"
            allow="encrypted-media; clipboard-write; picture-in-picture"
            className="block w-full border-0"
            style={{ minHeight: provider === "instagram" ? 560 : 420 }}
          />
        </div>
      )}
      <a
        href={normalized.url}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        {renderMode === "external" ? "Abrir video en Facebook" : "Ver la publicación original"}
        <ExternalLink className="h-3.5 w-3.5" />
      </a>
    </section>
  );
}
