/**
 * Turns an internal storage path into something a model provider can actually
 * fetch.
 *
 * `storagePut` returns a *site-relative* path like `/manus-storage/foo.png`,
 * which our own Express app proxies. That works fine in the browser and is the
 * right thing to store in the database, but a model provider fetching the URL
 * from its own network has no host to resolve — the read silently comes back
 * empty, which is exactly how a perfectly legible screenshot ended up reported
 * as unreadable.
 *
 * So every time media is handed to a model, the path is resolved to a signed,
 * absolute URL first. Absolute URLs the editor pasted are passed through
 * untouched.
 */

import { storageGetSignedUrl } from "./storage";

/** Prefix used by `storagePut`/`storageGet` for site-relative paths. */
const STORAGE_PREFIX = "/manus-storage/";

/** Whether the URL can already be fetched from anywhere. */
export const isAbsoluteUrl = (url: string): boolean =>
  /^https?:\/\//i.test(url.trim());

/** Whether the URL is inline data that needs no fetching at all. */
export const isDataUrl = (url: string): boolean =>
  /^data:/i.test(url.trim());

/** Extracts the storage key from a site-relative storage path. */
export const storageKeyOf = (url: string): string | undefined => {
  const trimmed = url.trim();
  if (!trimmed.startsWith(STORAGE_PREFIX)) return undefined;
  const key = trimmed.slice(STORAGE_PREFIX.length).split("?")[0];
  return key.length > 0 ? key : undefined;
};

/**
 * Resolves media for model consumption.
 *
 * Returns the URL to send, or `undefined` when the input is a storage path whose
 * signature could not be produced — in which case the caller must report a real
 * failure rather than pretend the material was illegible.
 */
export async function resolveModelMediaUrl(
  url: string
): Promise<string | undefined> {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return undefined;
  if (isDataUrl(trimmed) || isAbsoluteUrl(trimmed)) return trimmed;

  const key = storageKeyOf(trimmed);
  if (!key) return undefined;

  try {
    const signed = await storageGetSignedUrl(key);
    return isAbsoluteUrl(signed) ? signed : undefined;
  } catch (error) {
    console.error(
      "[mediaUrl] no se pudo firmar la URL de almacenamiento:",
      error instanceof Error ? error.message : error
    );
    return undefined;
  }
}
