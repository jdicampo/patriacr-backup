/**
 * House creatives shown in the reserved ad wells while Google AdSense is still
 * under review. Each placement keeps the exact geometry of the IAB format it
 * stands in for, so the day real ads take over the layout does not shift.
 *
 * The images are generated art hosted on the project storage; the copy lives
 * here (not baked into the image) for the accessible alt text and for the
 * text-only fallback used on very narrow screens.
 */
export type AdPlacement = "top" | "sidebar" | "in-content" | "home-mid";

export type HouseCreative = {
  /** Generated artwork for the placement. */
  image: string;
  /** Accessible description of the creative. */
  alt: string;
  /** Short label rendered on the narrow-screen text fallback. */
  kicker: string;
  headline: string;
  cta: string;
};

export const HOUSE_ADVERTISER = "CloudLearningCenter.lat";
export const HOUSE_AD_URL = "https://cloudlearningcenter.lat";

/**
 * Interruptor editorial temporal: al estar desactivado, `AdSlot` no renderiza
 * creatividad, AdSense, etiqueta ni espacio reservado en ninguna vista pública.
 * Para reactivar toda la publicidad basta cambiarlo a `true`.
 */
export const PUBLIC_ADS_ENABLED = false;

/** Central promotional partner block on the homepage, kept reversible. */
export const PROMO_BLOCK_ENABLED = false;

/**
 * Narrow-screen creative for the top well. A 5:1 leaderboard shrinks to ~70px
 * tall on a 375px phone, which makes the copy unreadable, so below the `sm`
 * breakpoint the top well swaps to this medium-rectangle artwork. AdSense does
 * the same thing with responsive units, so the behaviour matches what the real
 * ads will do after approval.
 */
export const HOUSE_MOBILE_TOP = {
  image: "/manus-storage/clc-ad-mobile_d7a035c8.png",
  ratio: "4 / 3",
} as const;

export const HOUSE_CREATIVES: Record<AdPlacement, HouseCreative> = {
  top: {
    image: "/manus-storage/clc-ad-leaderboard-trim_af3e93f5.png",
    alt: "Cloud Learning Center: cursos en linea con certificacion. Ver cursos en cloudlearningcenter.lat",
    kicker: "Formacion en tecnologia",
    headline: "Cloud Learning Center: cursos en linea con certificacion",
    cta: "Ver cursos",
  },
  sidebar: {
    image: "/manus-storage/clc-ad-sidebar_5268ae40.png",
    alt: "Cloud Learning Center: certificaciones en la nube, datos e inteligencia artificial. Inscribirse en cloudlearningcenter.lat",
    kicker: "Formacion en tecnologia",
    headline: "Certificaciones en la nube, datos e inteligencia artificial",
    cta: "Inscribirse",
  },
  "in-content": {
    image: "/manus-storage/clc-ad-incontent_d74d11d5.png",
    alt: "Cloud Learning Center: aprenda a su ritmo con certificacion. Conocer los cursos en cloudlearningcenter.lat",
    kicker: "Formacion en tecnologia",
    headline: "Aprenda a su ritmo y obtenga su certificacion",
    cta: "Conocer los cursos",
  },
  // Same geometry as the in-content well, so it reuses that creative while its
  // own AdSense unit is unset.
  "home-mid": {
    image: "/manus-storage/clc-ad-incontent_d74d11d5.png",
    alt: "Cloud Learning Center: aprenda a su ritmo con certificacion. Conocer los cursos en cloudlearningcenter.lat",
    kicker: "Formacion en tecnologia",
    headline: "Aprenda a su ritmo y obtenga su certificacion",
    cta: "Conocer los cursos",
  },
};

/**
 * Aspect ratio reserved by each well. Keeping the ratio on the wrapper (instead
 * of letting the image dictate the height) means the space is identical whether
 * a house creative or a real AdSense unit fills it, so approval day brings no
 * layout shift. Values match the trimmed artwork so the creative fills the well
 * edge to edge without white bars.
 */
export const PLACEMENT_RATIO: Record<AdPlacement, string> = {
  top: "5.062 / 1",
  sidebar: "0.8 / 1",
  "in-content": "2.333 / 1",
  "home-mid": "2.333 / 1",
};

/** What a given ad well should render right now. */
export type AdFill = "adsense" | "house" | "empty";

/**
 * Decides, per placement, what fills the well. The order is deliberate: a paid
 * AdSense unit always wins, the house creative only covers the wait for
 * approval, and the bare frame is the last resort. Because the decision is
 * driven purely by saved settings, pasting a slot id in the dashboard flips
 * that space to live ads with no code change and no deploy.
 */
export const resolveAdFill = ({
  adsenseEnabled,
  clientId,
  slotId,
  houseAdsEnabled,
}: {
  adsenseEnabled: boolean;
  clientId: string;
  slotId: string;
  houseAdsEnabled: boolean;
}): AdFill => {
  if (adsenseEnabled && clientId.trim() !== "" && slotId.trim() !== "") {
    return "adsense";
  }
  return houseAdsEnabled ? "house" : "empty";
};
