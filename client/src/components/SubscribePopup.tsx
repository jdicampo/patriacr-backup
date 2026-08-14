import { useEffect, useState } from "react";
import { CONFIG_KEYS } from "@shared/sections";
import { Loader2, Mail, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { LOGO_URL, configFlag, configValue } from "@/lib/site";
import { trpc } from "@/lib/trpc";

const STORAGE_KEY = "patriacr:newsletter-popup";
const FALLBACK_DELAY_MS = 60_000;
const INTERACTION_DELAY_MS = 3_000;

/**
 * Newsletter capture shown shortly after the first page load. Dismissals and
 * successful signups are remembered in localStorage so readers are not nagged.
 */
export function SubscribePopup() {
  const { config } = useSiteConfig();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");

  const enabled = configFlag(config, CONFIG_KEYS.popupEnabled);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;
    if (window.localStorage.getItem(STORAGE_KEY)) return;
    let shown = false;
    let interactionTimer: number | undefined;
    const show = () => {
      if (shown) return;
      shown = true;
      setOpen(true);
    };
    const onInteraction = () => {
      if (interactionTimer !== undefined) return;
      interactionTimer = window.setTimeout(show, INTERACTION_DELAY_MS);
      window.removeEventListener("pointerdown", onInteraction);
      window.removeEventListener("keydown", onInteraction);
      window.removeEventListener("scroll", onInteraction);
    };
    window.addEventListener("pointerdown", onInteraction, { once: true, passive: true });
    window.addEventListener("keydown", onInteraction, { once: true });
    window.addEventListener("scroll", onInteraction, { once: true, passive: true });
    const fallback = window.setTimeout(show, FALLBACK_DELAY_MS);
    return () => {
      window.clearTimeout(fallback);
      if (interactionTimer !== undefined) window.clearTimeout(interactionTimer);
      window.removeEventListener("pointerdown", onInteraction);
      window.removeEventListener("keydown", onInteraction);
      window.removeEventListener("scroll", onInteraction);
    };
  }, [enabled]);

  const dismiss = (remember = true) => {
    setOpen(false);
    if (remember && typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    }
  };

  const subscribe = trpc.site.subscribe.useMutation({
    onSuccess: () => {
      toast.success("Suscripción confirmada. Gracias por leer PatriaCR.");
      dismiss();
    },
    onError: () =>
      toast.error("No pudimos registrar el correo. Intente de nuevo."),
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-foreground/50 p-4 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="newsletter-title"
      onClick={event => {
        if (event.target === event.currentTarget) dismiss();
      }}>
      <div
        className="relative w-full max-w-md overflow-hidden border border-border bg-background shadow-2xl"
        style={{
          animation: "rise-in 260ms cubic-bezier(0.23, 1, 0.32, 1) both",
        }}>
        <button
          type="button"
          onClick={() => dismiss()}
          aria-label="Cerrar"
          className="absolute right-3 top-3 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <X className="h-4 w-4" />
        </button>

        <div className="border-b-2 border-primary bg-muted/40 px-6 pb-5 pt-7 text-center">
          <img src={LOGO_URL} alt="PatriaCR" className="mx-auto h-16 w-auto" />
        </div>

        <div className="px-6 py-6">
          <h2
            id="newsletter-title"
            className="text-center text-2xl font-bold leading-tight">
            {configValue(config, CONFIG_KEYS.popupTitle)}
          </h2>
          <p className="mt-2 text-center text-sm leading-relaxed text-muted-foreground">
            {configValue(config, CONFIG_KEYS.popupSubtitle)}
          </p>

          <form
            className="mt-5 space-y-3"
            onSubmit={event => {
              event.preventDefault();
              if (!email.trim()) return;
              subscribe.mutate({
                email: email.trim(),
                name: name.trim() || undefined,
                source: "popup",
              });
            }}>
            <Input
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder="Su nombre (opcional)" />
            <Input
              type="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="correo@ejemplo.com" />
            <Button
              type="submit"
              className="w-full"
              disabled={subscribe.isPending}>
              {subscribe.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Mail />
              )}
              Quiero suscribirme
            </Button>
          </form>

          <button
            type="button"
            onClick={() => dismiss()}
            className="mt-3 w-full text-center text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground">
            Continuar sin suscribirme
          </button>
        </div>
      </div>
    </div>
  );
}
