import { createContext, useContext, type ReactNode } from "react";
import { trpc } from "@/lib/trpc";
import type { SiteConfig } from "@/lib/site";

type SiteConfigValue = {
  config: SiteConfig | undefined;
  isLoading: boolean;
};

const SiteConfigContext = createContext<SiteConfigValue>({
  config: undefined,
  isLoading: true,
});

/**
 * Loads the public site settings once and shares them with every public page so
 * ads, social links, the popup and the promo block stay in sync.
 */
export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const { data, isLoading } = trpc.site.config.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return (
    <SiteConfigContext.Provider value={{ config: data, isLoading }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export const useSiteConfig = () => useContext(SiteConfigContext);
