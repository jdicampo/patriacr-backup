/**
 * Editorial taxonomy shared by the server and the client.
 * `scope` decides whether the automated newsroom looks for Costa Rican or
 * global stories when generating drafts for that section.
 */
export type SectionScope = "costa-rica" | "global";

/** Editorial workflow states for an article. */
export const ARTICLE_STATUSES = ["pending", "published", "rejected"] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const ARTICLE_STATUS_LABELS: Record<ArticleStatus, string> = {
  pending: "Pendiente",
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
  adsenseEnabled: "adsenseEnabled",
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
} as const;

export type ConfigKey = (typeof CONFIG_KEYS)[keyof typeof CONFIG_KEYS];

export const CONFIG_DEFAULTS: Record<ConfigKey, string> = {
  contactEmail: "contacto@patriacr.com",
  siteTagline: "Noticias de Costa Rica, verificadas y al día",
  adsenseClientId: "",
  adsenseSlotTop: "",
  adsenseSlotSidebar: "",
  adsenseSlotInContent: "",
  adsenseEnabled: "false",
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
