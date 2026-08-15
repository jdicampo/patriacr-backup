import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SubscribePopup } from "@/components/SubscribePopup";

// La captación emergente queda desactivada por decisión editorial. Se conserva
// el componente y la gestión de suscriptores para poder reactivarla sin migrar
// datos ni reconstruir el formulario.
const LEADS_MODAL_ENABLED = false;

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      {LEADS_MODAL_ENABLED ? <SubscribePopup /> : null}
    </div>
  );
}
