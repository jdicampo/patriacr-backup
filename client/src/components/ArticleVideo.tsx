/**
 * Video player for a note, plus the structured data that makes it findable.
 *
 * A note carries at most one video and it arrives as a single stored URL, so the
 * component decides how to render it: a YouTube link becomes an embedded player,
 * anything else is a file we host and goes into a native `<video>` tag.
 *
 * The `VideoObject` markup is emitted alongside either one, because the player
 * itself tells a crawler nothing: Google needs a name, a description, a
 * thumbnail and an upload date to consider the video for indexing. For a YouTube
 * video the thumbnail comes from YouTube. A hosted video deliberately has no
 * borrowed still image: the browser keeps its own native video frame instead.
 */

/** Recognises the shapes of a YouTube URL that reach the stored field. */
export const youTubeIdFrom = (value: string | null | undefined): string | null => {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const match =
    /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/.exec(
      raw
    );
  return match ? match[1] : null;
};

export const videoThumbnailUrl = (url: string): string | null => {
  const youTube = youTubeIdFrom(url);
  return youTube ? `https://i.ytimg.com/vi/${youTube}/hqdefault.jpg` : null;
};

export function ArticleVideo({
  url,
  title,
  description,
  uploadDate,
  className,
}: {
  url: string;
  title: string;
  description: string;
  uploadDate?: string | Date | null;
  /**
   * Vertical spacing is decided by the page, not here: the player sits between
   * paragraphs and how much air it needs depends on what surrounds it.
   */
  className?: string;
}) {
  const youTube = youTubeIdFrom(url);
  const thumbnail = videoThumbnailUrl(url);
  const uploaded = uploadDate
    ? new Date(uploadDate).toISOString()
    : new Date().toISOString();

  // Only fields we can state truthfully are emitted. Duration is deliberately
  // absent: we do not decode the file, and a guessed ISO 8601 duration would be
  // wrong metadata rather than missing metadata.
  const videoObject: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: title,
    description,
    uploadDate: uploaded,
  };
  if (thumbnail) videoObject.thumbnailUrl = [thumbnail];
  if (youTube) {
    videoObject.embedUrl = `https://www.youtube-nocookie.com/embed/${youTube}`;
    videoObject.contentUrl = `https://www.youtube.com/watch?v=${youTube}`;
  } else {
    videoObject.contentUrl =
      typeof window !== "undefined" && url.startsWith("/")
        ? `${window.location.origin}${url}`
        : url;
  }

  return (
    <figure className={className ?? "mt-6"}>
      {youTube ? (
        <div className="relative w-full overflow-hidden bg-black pt-[56.25%]">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${youTube}`}
            title={title}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 h-full w-full" />
        </div>
      ) : (
        <video
          src={url}
          controls
          preload="metadata"
          playsInline
          className="w-full bg-black" />
      )}
      <figcaption className="mt-2 border-l-2 border-border pl-3 text-xs text-muted-foreground">
        {youTube
          ? "Video: reproducción incrustada desde YouTube."
          : "Video aportado a la redacción de PatriaCR."}
      </figcaption>
      <script
        type="application/ld+json"
        // Structured data must reach the DOM as raw JSON; React would otherwise
        // escape it into something a crawler cannot parse.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(videoObject) }} />
    </figure>
  );
}
