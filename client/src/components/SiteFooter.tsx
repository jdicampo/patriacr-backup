import { useState } from "react";
import { Link } from "wouter";
import { CONFIG_KEYS, SECTION_LIST } from "@shared/sections";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SocialLinks } from "@/components/SocialLinks";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { LOGO_URL, configValue } from "@/lib/site";
import { trpc } from "@/lib/trpc";

export function SiteFooter() {
  const { config } = useSiteConfig();
  const [email, setEmail] = useState("");

  const subscribe = trpc.site.subscribe.useMutation({
    onSuccess: () => {
      toast.success("Gracias por suscribirse a PatriaCR");
      setEmail("");
    },
    onError: () =>
      toast.error("No pudimos registrar el correo. Intente de nuevo."),
  });

  const contactEmail = configValue(config, CONFIG_KEYS.contactEmail);

  return (
    <footer className="mt-16 border-t-2 border-foreground bg-background">
      <div className="container py-10">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_2fr]">
          <div>
            <img src={LOGO_URL} alt="PatriaCR" width={384} height={140} className="h-20 w-auto md:h-24" loading="lazy" decoding="async" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {configValue(config, CONFIG_KEYS.siteTagline)}. Cobertura de
              sucesos, política, economía, deportes y tecnología para la
              audiencia costarricense.
            </p>
            <SocialLinks size="lg" variant="solid" className="mt-5" />
          </div>

          <div className="grid gap-8 sm:grid-cols-3">
            <div>
              <h3 className="kicker mb-3 text-foreground">Secciones</h3>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {SECTION_LIST.slice(0, 4).map(section => (
                  <li key={section.slug}>
                    <Link
                      href={`/seccion/${section.slug}`}
                      className="transition-colors hover:text-foreground">
                      {section.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="kicker mb-3 text-foreground">Más temas</h3>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {SECTION_LIST.slice(4).map(section => (
                  <li key={section.slug}>
                    <Link
                      href={`/seccion/${section.slug}`}
                      className="transition-colors hover:text-foreground">
                      {section.label}
                    </Link>
                  </li>
                ))}
                <li className="pt-2">
                  <Link
                    href="/archivo"
                    className="font-semibold text-foreground transition-colors hover:text-primary">
                    Noticias Pasadas
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="kicker mb-3 text-foreground">Boletín</h3>
              <p className="mb-3 text-sm text-muted-foreground">
                Titulares y promociones en su correo.
              </p>
              <form
                className="space-y-2"
                onSubmit={event => {
                  event.preventDefault();
                  if (!email.trim()) return;
                  subscribe.mutate({ email: email.trim(), source: "footer" });
                }}>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="h-9" />
                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={subscribe.isPending}>
                  {subscribe.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Mail />
                  )}
                  Suscribirme
                </Button>
              </form>
              <p className="mt-4 text-xs text-muted-foreground">
                Contacto:{" "}
                <a
                  href={`mailto:${contactEmail}`}
                  className="underline underline-offset-2">
                  {contactEmail}
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} PatriaCR. Todos los derechos
            reservados.
          </p>
          <div className="flex gap-4">
            <Link href="/contacto" className="hover:text-foreground">
              Contacto
            </Link>
            <Link href="/archivo" className="hover:text-foreground">
              Noticias Pasadas
            </Link>
            <Link
              href="/principios-editoriales"
              className="hover:text-foreground">
              Principios editoriales
            </Link>
            <Link href="/dashboard" className="hover:text-foreground">
              Acceso redacción
            </Link>
          </div>
        </div>

        {/*
          Site-wide disclosure, deliberately the smallest type on the page. It
          lives only here: no individual story carries the label, so the note
          itself reads as editorial copy.
        */}
        <p className="mt-4 text-[10px] leading-relaxed text-muted-foreground/70">
          PatriaCR elabora sus contenidos a partir de fuentes verificadas y se
          apoya en herramientas tecnológicas, incluida la inteligencia
          artificial, para la redacción, la edición y la ilustración de las
          notas. Toda publicación pasa por revisión editorial antes de salir al
          aire.
        </p>
      </div>
    </footer>
  );
}
