import { CONFIG_KEYS } from "@shared/sections";
import { ArrowRight, GraduationCap } from "lucide-react";
import {
  PROMO_IMAGE_FALLBACK,
  configFlag,
  configValue,
} from "@/lib/site";
import { PROMO_BLOCK_ENABLED } from "@/lib/houseAds";
import { useSiteConfig } from "@/contexts/SiteConfigContext";

/**
 * Sponsored placement for cloudlearningcenter.lat. Labelled as a partner block
 * so it reads clearly as promotion rather than editorial content.
 */
export function PromoBlock() {
  const { config } = useSiteConfig();
  // The central partner creative is hidden separately from the ad wells so it
  // leaves no heading or reserved gap while the campaign is paused.
  if (!PROMO_BLOCK_ENABLED) return null;
  if (!configFlag(config, CONFIG_KEYS.promoEnabled)) return null;

  const title = configValue(config, CONFIG_KEYS.promoTitle);
  const description = configValue(config, CONFIG_KEYS.promoDescription);
  const url = configValue(config, CONFIG_KEYS.promoUrl);
  const cta = configValue(config, CONFIG_KEYS.promoCta);
  const image =
    configValue(config, CONFIG_KEYS.promoImageUrl) || PROMO_IMAGE_FALLBACK;

  return (
    <section className="overflow-hidden border border-border bg-muted/30">
      <div className="flex items-center justify-between border-b border-border bg-foreground px-4 py-1.5">
        <span className="kicker text-background/90">Espacio del aliado</span>
        <span className="kicker text-background/60">cloudlearningcenter.lat</span>
      </div>

      <div className="grid md:grid-cols-[1.05fr_1fr]">
        <a
          href={url}
          target="_blank"
          rel="noreferrer noopener sponsored"
          className="group block overflow-hidden bg-muted">
          <img
            src={image}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        </a>

        <div className="flex flex-col justify-center gap-3 p-6">
          <div className="flex items-center gap-2 text-primary">
            <GraduationCap className="h-5 w-5" />
            <span className="kicker">Formación en tecnología</span>
          </div>
          <h2 className="font-serif text-2xl font-bold leading-tight md:text-3xl">
            {title}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
          <a
            href={url}
            target="_blank"
            rel="noreferrer noopener sponsored"
            className="mt-1 inline-flex w-fit items-center gap-2 border-b-2 border-primary pb-1 text-sm font-semibold text-foreground transition-colors hover:text-primary">
            {cta}
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
