import sharp from "sharp";
import { resolveModelMediaUrl } from "./mediaUrl";
import { storagePut } from "./storage";

export type ArticleImageVariants = {
  imageCardUrl: string;
  imageHeroUrl: string;
  imageMobileUrl: string;
};

export type ArticleImageVariantBuffers = {
  card: Buffer;
  hero: Buffer;
  mobile: Buffer;
};

const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

async function fetchSourceImage(url: string): Promise<Response> {
  let lastResponse: Response | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url);
    if (response.ok) return response;
    lastResponse = response;
    if (![429, 502, 503, 504].includes(response.status) || attempt === 2) {
      break;
    }
    await pause(600 * (attempt + 1));
  }

  throw new Error(
    `No se pudo descargar la portada para optimizarla (${lastResponse?.status ?? "sin respuesta"}).`
  );
}

/**
 * Creates the three derivatives used by cards, desktop lead stories and mobile
 * lead stories. The source cover is intentionally kept untouched for the full
 * article and editorial audit.
 */
export async function createArticleImageVariantBuffers(
  source: Buffer
): Promise<ArticleImageVariantBuffers> {
  const normalized = sharp(source, { failOn: "none" }).rotate();
  const [card, hero, mobile] = await Promise.all([
    normalized
      .clone()
      .resize({ width: 640, withoutEnlargement: true })
      .webp({ quality: 76, effort: 5 })
      .toBuffer(),
    normalized
      .clone()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 85, effort: 4 })
      .toBuffer(),
    normalized
      .clone()
      .resize({ width: 576, withoutEnlargement: true })
      .webp({ quality: 72, effort: 6 })
      .toBuffer(),
  ]);

  return { card, hero, mobile };
}

/**
 * Downloads a cover, creates its responsive WebP variants and stores them in
 * project storage. A signed storage URL is used for site-relative uploads, so
 * generation does not depend on the public domain being available.
 */
export async function createArticleImageVariantsFromUrl(
  imageUrl: string,
  articleReference: number
): Promise<ArticleImageVariants> {
  const sourceUrl =
    (await resolveModelMediaUrl(imageUrl)) ??
    (/^https?:\/\//i.test(imageUrl.trim())
      ? imageUrl.trim()
      : new URL(imageUrl, "https://patriacr.com").toString());
  const response = await fetchSourceImage(sourceUrl);

  const buffers = await createArticleImageVariantBuffers(
    Buffer.from(await response.arrayBuffer())
  );
  const [card, hero, mobile] = await Promise.all([
    storagePut(
      `portadas/tarjetas/nota-${articleReference}.webp`,
      buffers.card,
      "image/webp"
    ),
    storagePut(
      `portadas/portada-web/nota-${articleReference}.webp`,
      buffers.hero,
      "image/webp"
    ),
    storagePut(
      `portadas/portada-movil/nota-${articleReference}.webp`,
      buffers.mobile,
      "image/webp"
    ),
  ]);

  return {
    imageCardUrl: card.url,
    imageHeroUrl: hero.url,
    imageMobileUrl: mobile.url,
  };
}
