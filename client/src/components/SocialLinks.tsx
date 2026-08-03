import { CONFIG_KEYS } from "@shared/sections";
import { Facebook, Instagram, MessageCircle } from "lucide-react";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { configValue } from "@/lib/site";
import { cn } from "@/lib/utils";

const SIZE = {
  sm: "h-8 w-8 [&_svg]:h-4 [&_svg]:w-4",
  md: "h-9 w-9 [&_svg]:h-[18px] [&_svg]:w-[18px]",
  lg: "h-11 w-11 [&_svg]:h-5 [&_svg]:w-5",
} as const;

/**
 * WhatsApp / Facebook / Instagram links. Rendered in the header, the footer and
 * on every article page; the URLs are editable from the dashboard.
 */
export function SocialLinks({
  size = "md",
  variant = "ghost",
  className,
}: {
  size?: keyof typeof SIZE;
  variant?: "ghost" | "solid" | "outline";
  className?: string;
}) {
  const { config } = useSiteConfig();

  const links = [
    {
      name: "WhatsApp",
      href: configValue(config, CONFIG_KEYS.whatsappUrl),
      icon: MessageCircle,
      brand: "#25D366",
    },
    {
      name: "Facebook",
      href: configValue(config, CONFIG_KEYS.facebookUrl),
      icon: Facebook,
      brand: "#1877F2",
    },
    {
      name: "Instagram",
      href: configValue(config, CONFIG_KEYS.instagramUrl),
      icon: Instagram,
      brand: "#C13584",
    },
  ].filter(link => link.href);

  if (links.length === 0) return null;

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {links.map(link => (
        <a
          key={link.name}
          href={link.href}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={link.name}
          title={link.name}
          className={cn(
            "inline-flex items-center justify-center rounded-full transition-all duration-150",
            SIZE[size],
            variant === "ghost" &&
              "text-muted-foreground hover:bg-muted hover:text-foreground",
            variant === "outline" &&
              "border border-border text-foreground hover:border-foreground",
            variant === "solid" && "text-white"
          )}
          style={
            variant === "solid" ? { backgroundColor: link.brand } : undefined
          }>
          <link.icon strokeWidth={2} />
        </a>
      ))}
    </div>
  );
}

