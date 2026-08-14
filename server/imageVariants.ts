import sharp from "sharp";
import { storagePut } from "./storage";

function toFetchUrl(imageUrl: string): string {
  return imageUrl.startsWith("http")
    ? imageUrl
    : new URL(imageUrl, "https://patriacr.com").toString();
}

/**
 * Creates a lightweight WebP derivative for list and homepage cards. The original
 * image remains untouched and continues serving article pages and editorial review.
 */
export async function createArticleImageVariantsFromUrl(
  imageUrl: string,
  articleReference: number,
): Promise<{ imageCardUrl: string; imageHeroUrl: string; imageMobileUrl: string }> {
  const source = await fetch(toFetchUrl(imageUrl));
  if (!source.ok) {
    throw new Error(`No se pudo descargar la portada para optimizarla (${source.status}).`);
  }

  const bytes = Buffer.from(await source.arrayBuffer());
  const normalized = sharp(bytes, { failOn: "none" }).rotate();
  const card = await normalized
    .clone()
    .resize({ width: 640, withoutEnlargement: true })
    .webp({ quality: 76, effort: 5 })
    .toBuffer();
  const hero = await normalized
    .clone()
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 85, effort: 4 })
    .toBuffer();
  const mobile = await normalized
    .clone()
    .resize({ width: 576, withoutEnlargement: true })
    .webp({ quality: 72, effort: 6 })
    .toBuffer();

  const cardStored = await storagePut(
    `portadas/tarjetas/nota-${articleReference}.webp`,
    card,
    "image/webp",
  );
  const heroStored = await storagePut(
    `portadas/portada-web/nota-${articleReference}.webp`,
    hero,
    "image/webp",
  );
  const mobileStored = await storagePut(
    `portadas/portada-movil/nota-${articleReference}.webp`,
    mobile,
    "image/webp",
  );
  return {
    imageCardUrl: cardStored.url,
    imageHeroUrl: heroStored.url,
    imageMobileUrl: mobileStored.url,
  };
}
