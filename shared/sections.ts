/**
 * Editorial taxonomy shared by the server and the client.
 * `scope` decides whether the automated newsroom looks for Costa Rican or
 * global stories when generating drafts for that section.
 */
export type SectionScope = "costa-rica" | "global";

/** Editorial workflow states for an article. */
export const ARTICLE_STATUSES = [
  "pending",
  "semiaprobada",
  "trabajada",
  "published",
  "rejected",
] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const ARTICLE_STATUS_LABELS: Record<ArticleStatus, string> = {
  pending: "Pendiente",
  semiaprobada: "Semiaprobada",
  trabajada: "Trabajada",
  published: "Publicada",
  rejected: "Descartada",
};

export type SectionDefinition = {
  slug: SectionKey;
  label: string;
  /** Short editorial description used on listing pages and meta tags. */
  tagline: string;
  scope: SectionScope;
  /** Accent color token used for the section kicker rule. */
  accent: string;
};

export const SECTION_KEYS = [
  "sucesos",
  "nacionales",
  "deportes",
  "internacionales",
  "tecnologia",
  "politica",
  "entretenimiento",
  "negocios",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

export const SECTIONS: Record<SectionKey, SectionDefinition> = {
  sucesos: {
    slug: "sucesos",
    label: "Sucesos",
    tagline:
      "Seguridad, emergencias y hechos judiciales que marcan el pulso diario del país.",
    scope: "costa-rica",
    accent: "#E11D2E",
  },
  nacionales: {
    slug: "nacionales",
    label: "Nacionales",
    tagline:
      "La agenda nacional: instituciones, comunidades y decisiones que afectan a los costarricenses.",
    scope: "costa-rica",
    accent: "#1F2A5B",
  },
  deportes: {
    slug: "deportes",
    label: "Deportes",
    tagline:
      "Fútbol nacional, selección, ligas menores y el desempeño tico en competencias internacionales.",
    scope: "costa-rica",
    accent: "#0F766E",
  },
  internacionales: {
    slug: "internacionales",
    label: "Internacionales",
    tagline:
      "Las noticias del mundo que explican el contexto global desde una mirada centroamericana.",
    scope: "global",
    accent: "#3B5BA5",
  },
  tecnologia: {
    slug: "tecnologia",
    label: "Tecnología",
    tagline:
      "Innovación, inteligencia artificial, ciberseguridad y la economía digital global.",
    scope: "global",
    accent: "#5B21B6",
  },
  politica: {
    slug: "politica",
    label: "Política",
    tagline:
      "Asamblea Legislativa, Casa Presidencial, partidos y el debate público costarricense.",
    scope: "costa-rica",
    accent: "#B45309",
  },
  entretenimiento: {
    slug: "entretenimiento",
    label: "Entretenimiento",
    tagline:
      "Cultura, música, farándula y la escena artística que se vive en Costa Rica.",
    scope: "costa-rica",
    accent: "#BE185D",
  },
  negocios: {
    slug: "negocios",
    label: "Negocios",
    tagline:
      "Mercados, inversión, comercio y las tendencias economicas que mueven al mundo.",
    scope: "global",
    accent: "#166534",
  },
};

export const SECTION_LIST: SectionDefinition[] = SECTION_KEYS.map(
  key => SECTIONS[key]
);

export const isSectionKey = (value: string): value is SectionKey =>
  (SECTION_KEYS as readonly string[]).includes(value);

export const sectionLabel = (key: string): string =>
  isSectionKey(key) ? SECTIONS[key].label : key;

/** Rating ceiling / floor for the internal editorial score. */
export const RATING_MIN = 1;
export const RATING_MAX = 5;

/** Editable site settings and their fallback values. */
export const CONFIG_KEYS = {
  contactEmail: "contactEmail",
  siteTagline: "siteTagline",
  adsenseClientId: "adsenseClientId",
  adsenseSlotTop: "adsenseSlotTop",
  adsenseSlotSidebar: "adsenseSlotSidebar",
  adsenseSlotInContent: "adsenseSlotInContent",
  /**
   * Wide banner between blocks on listing pages. Separate from
   * `adsenseSlotInContent`, which is the fluid in-article unit used inside a
   * story: mixing them would report both positions as one and force one format
   * on a placement it does not suit.
   */
  adsenseSlotHomeMid: "adsenseSlotHomeMid",
  adsenseEnabled: "adsenseEnabled",
  houseAdsEnabled: "houseAdsEnabled",
  whatsappUrl: "whatsappUrl",
  facebookUrl: "facebookUrl",
  instagramUrl: "instagramUrl",
  popupEnabled: "popupEnabled",
  popupTitle: "popupTitle",
  popupSubtitle: "popupSubtitle",
  promoEnabled: "promoEnabled",
  promoTitle: "promoTitle",
  promoDescription: "promoDescription",
  promoUrl: "promoUrl",
  promoImageUrl: "promoImageUrl",
  promoCta: "promoCta",
  automationEnabled: "automationEnabled",
  automationPerSection: "automationPerSection",
  autoPublish: "autoPublish",
  /**
   * Whether the newsroom is allowed to illustrate a note on its own — free
   * photograph first, generated context artwork second. Off means every note is
   * stored with no cover so the editor attaches the real photograph.
   */
  imageGenerationEnabled: "imageGenerationEnabled",
  /**
   * Outlets whose stories always wait for an editor, whatever `autoPublish` says
   * and whatever the fact-check verdict is. Comma separated domains.
   */
  reviewSources: "reviewSources",
  newsFreshnessHours: "newsFreshnessHours",
  homeExpiryDays: "homeExpiryDays",
  sectionExpiryDays: "sectionExpiryDays",
  socialEnabled: "socialEnabled",
  socialToFacebook: "socialToFacebook",
  socialToInstagram: "socialToInstagram",
  socialLinkInComment: "socialLinkInComment",
  socialMaxPerDay: "socialMaxPerDay",
  socialMinGapMinutes: "socialMinGapMinutes",
  socialBacklogTarget: "socialBacklogTarget",
  socialMinRating: "socialMinRating",
  socialSiteUrl: "socialSiteUrl",
  /** Last token-expiry notice sent to the owner, as `level:daysLeft`. */
  socialTokenNotice: "socialTokenNotice",
} as const;

export type ConfigKey = (typeof CONFIG_KEYS)[keyof typeof CONFIG_KEYS];

export const CONFIG_DEFAULTS: Record<ConfigKey, string> = {
  contactEmail: "contacto@patriacr.com",
  siteTagline: "Noticias de Costa Rica, verificadas y al día",
  adsenseClientId: "",
  adsenseSlotTop: "",
  adsenseSlotSidebar: "",
  adsenseSlotInContent: "",
  adsenseSlotHomeMid: "",
  adsenseEnabled: "false",
  houseAdsEnabled: "true",
  whatsappUrl: "https://wa.me/50600000000",
  facebookUrl: "https://facebook.com/patriacr",
  instagramUrl: "https://instagram.com/patriacr",
  popupEnabled: "true",
  popupTitle: "Reciba las noticias de Costa Rica",
  popupSubtitle:
    "Suscríbase gratis y reciba los titulares más importantes y promociones exclusivas en su correo.",
  promoEnabled: "true",
  promoTitle: "Cloud Learning Center",
  promoDescription:
    "Formación en la nube, certificaciones y cursos prácticos en español para impulsar su carrera en tecnología.",
  promoUrl: "https://cloudlearningcenter.lat",
  promoImageUrl: "",
  promoCta: "Conocer los cursos",
  automationEnabled: "true",
  automationPerSection: "3",
  // The editor supplies the photograph for every note, so neither the free-photo
  // search nor the artwork generator runs, and nothing publishes unattended.
  autoPublish: "false",
  imageGenerationEnabled: "false",
  reviewSources: "nacion.com, crhoy.com",
  newsFreshnessHours: "24",
  homeExpiryDays: "2",
  sectionExpiryDays: "7",
  // Distribution to social networks starts switched off: it only begins once an
  // editor turns it on from the panel, so a freshly deployed build can never
  // start posting to the real Page by accident.
  socialEnabled: "false",
  socialToFacebook: "true",
  socialToInstagram: "true",
  socialLinkInComment: "true",
  socialMaxPerDay: "18",
  socialMinGapMinutes: "20",
  socialBacklogTarget: "10",
  socialMinRating: "4",
  socialSiteUrl: "https://patriacr.com",
  socialTokenNotice: "",
};

/**
 * Hard ceiling imposed by Instagram: 25 published items per account in any
 * rolling 24 hour window, with Reels and Stories counting against the same
 * quota. Exceeding it returns API error 9, so the scheduler treats this as a
 * wall rather than a target.
 */
export const INSTAGRAM_DAILY_HARD_LIMIT = 25;

/** Editable bounds for the daily volume of social posts. */
// The floor is 10 rather than 1 because the agreed brief is "10 to 20 stories a
// day": a lower cap would silently starve the daily phase.
export const SOCIAL_MAX_PER_DAY_MIN = 10;
export const SOCIAL_MAX_PER_DAY_MAX = 20;

/** Editable bounds for the spacing between two social posts, in minutes. */
// Lowered from 20 to 15 at the owner's request ("una tanda cada 15 minutos").
// Facebook does not rate-limit Page posts at this pace; Instagram's own 25-per-day
// ceiling still applies and is enforced separately by INSTAGRAM_DAILY_HARD_LIMIT.
export const SOCIAL_MIN_GAP_MIN = 15;
export const SOCIAL_MIN_GAP_MAX = 240;

/**
 * Spacing used while loading the one-time backlog of already published stories.
 * Deliberately wider than the daily gap: the backlog exists to give the Page a
 * credible posting history, so it should look paced rather than dumped at once.
 */
export const SOCIAL_BACKLOG_GAP_MINUTES = 30;

/** Total stories the one-time backlog load is allowed to publish. */
export const SOCIAL_BACKLOG_MAX = 10;

/** Stories the one-time backlog load aims to publish. */
export const SOCIAL_BACKLOG_TARGET = 10;

/** Floor for the daily volume, so "10 to 20 a day" is honoured as a range. */
export const SOCIAL_DAILY_TARGET_MIN = 10;

/** Clamps a stored numeric setting into an allowed range. */
export const parseBoundedInt = (
  raw: string | number | undefined | null,
  fallback: number,
  min: number,
  max: number
): number => {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  const rounded = Math.round(parsed);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
};

/** Reads a stored boolean-ish config value. */
export const parseConfigFlag = (
  raw: string | undefined | null,
  fallback: boolean
): boolean => {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return fallback;
  }
  const value = String(raw).trim().toLowerCase();
  if (["true", "1", "yes", "si", "sí", "on"].includes(value)) return true;
  if (["false", "0", "no", "off"].includes(value)) return false;
  return fallback;
};

/**
 * Bounds for the ingestion freshness window, in hours.
 *
 * This is the setting that keeps the newsroom current: the automated rounds
 * refuse to write from any source item published longer ago than this. Two
 * hours is the tightest useful value (a slow news morning would yield nothing);
 * seventy-two is the loosest before "news" stops being news.
 */
export const FRESHNESS_MIN_HOURS = 2;
export const FRESHNESS_MAX_HOURS = 72;
export const FRESHNESS_DEFAULT_HOURS = 24;

/** Normalises a stored freshness value into a usable hour count. */
export const parseFreshnessHours = (
  raw: string | undefined | null,
  fallback: number = FRESHNESS_DEFAULT_HOURS
): number => {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  const rounded = Math.round(parsed);
  if (rounded < FRESHNESS_MIN_HOURS) return FRESHNESS_MIN_HOURS;
  if (rounded > FRESHNESS_MAX_HOURS) return FRESHNESS_MAX_HOURS;
  return rounded;
};

/**
 * Default editorial shelf life. Articles are never deleted: once they fall
 * outside these windows they stop appearing on the homepage / section pages and
 * remain reachable through the public archive (`/archivo`).
 */
export const EXPIRY_DEFAULTS = {
  /** Days an article stays on the homepage. */
  home: 2,
  /** Days an article stays on its section listing. */
  section: 7,
} as const;

/**
 * Low-frequency desks retain their stories longer on their own section page.
 * The homepage retains its separate, shorter editorial window.
 */
export const SECTION_EXPIRY_OVERRIDES: Partial<Record<SectionKey, number>> = {
  tecnologia: 14,
  negocios: 14,
};

/** Returns the section shelf life, preserving the configurable global default. */
export const sectionExpiryDays = (section: SectionKey, fallback: number): number =>
  SECTION_EXPIRY_OVERRIDES[section] ?? fallback;

/** Allowed range for the editable shelf-life values, in days. */
export const EXPIRY_MIN_DAYS = 1;
export const EXPIRY_MAX_DAYS = 365;

/**
 * Normalises a stored config value into a usable day count, falling back to the
 * provided default when the value is missing or nonsensical.
 */
export const parseExpiryDays = (
  raw: string | undefined | null,
  fallback: number
): number => {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return fallback;
  }
  const parsed = Number(raw);
  // Anything non-numeric or non-positive means "the editor never set this".
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  const rounded = Math.round(parsed);
  if (rounded < EXPIRY_MIN_DAYS) return EXPIRY_MIN_DAYS;
  if (rounded > EXPIRY_MAX_DAYS) return EXPIRY_MAX_DAYS;
  return rounded;
};

/** Timestamp cutoff for a shelf-life window measured backwards from `now`. */
export const expiryCutoff = (days: number, now: Date = new Date()): Date =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

/**
 * True when an article is still inside the given shelf-life window. Articles
 * without a usable reference date are treated as expired.
 */
export const isWithinExpiry = (
  reference: Date | string | null | undefined,
  days: number,
  now: Date = new Date()
): boolean => {
  if (!reference) return false;
  const stamp = reference instanceof Date ? reference : new Date(reference);
  if (Number.isNaN(stamp.getTime())) return false;
  return stamp.getTime() >= expiryCutoff(days, now).getTime();
};

/**
 * Normalises a source credit to a bare domain, so `https://www.nacion.com/x`
 * becomes `nacion.com`. Returns an empty string when nothing usable is left.
 */
export const normalizeSourceName = (raw: string | null | undefined): string => {
  if (!raw) return "";
  const candidate = raw
    .trim()
    // Markdown link such as "[crhoy.com](https://crhoy.com)" -> keep the label.
    .replace(/^!?\[([^\]]*)\]\([^)]*\)$/, "$1")
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "")
    .replace(/[<>()[\]"'`]/g, "")
    .trim()
    .toLowerCase()
    .slice(0, 120);

  // Only accept values that actually look like a domain (labels + TLD).
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(
    candidate
  )
    ? candidate
    : "";
};

/**
 * Builds a URL-safe slug from an article title. Accent characters are folded to
 * ASCII so `Educación` becomes `educacion`.
 */
export const slugify = (input: string): string =>
  input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 180)
    .replace(/^-|-$/g, "");
