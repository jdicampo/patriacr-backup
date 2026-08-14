import { CONFIG_DEFAULTS, type ConfigKey } from "@shared/sections";

// Trimmed, transparent, high-resolution nameplate (1056x320, ratio 3.3). The
// original file was a 500x500 canvas carrying ~36% horizontal and ~82% vertical
// whitespace, which visually capped how large the mark could render.
export const LOGO_URL = "/manus-storage/patriacr-logo-wide_f9c58b33.webp";
export const PROMO_IMAGE_FALLBACK =
  "/manus-storage/cloudlearningcenter-promo_ecbe7eb9.png";

export type SiteConfig = Record<string, string>;

/** Reads a setting with a safe fallback to the shared defaults. */
export const configValue = (
  config: SiteConfig | undefined,
  key: ConfigKey
): string => config?.[key] ?? CONFIG_DEFAULTS[key] ?? "";

export const configFlag = (
  config: SiteConfig | undefined,
  key: ConfigKey
): boolean => configValue(config, key) === "true";

/** Costa Rica local date, spelled out in Spanish. */
export const formatArticleDate = (value: Date | string | number): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
};

export const formatArticleDateTime = (
  value: Date | string | number
): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

/** Relative time for "hace X" labels on the homepage rail. */
export const relativeTime = (value: Date | string | number): string => {
  const date = value instanceof Date ? value : new Date(value);
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `hace ${days} d`;
  return formatArticleDate(date);
};

/** Estimated reading time from the markdown body. */
export const readingMinutes = (body: string): number => {
  const words = body.trim().split(/\s+/).length;
  return Math.max(1, Math.round(words / 210));
};
