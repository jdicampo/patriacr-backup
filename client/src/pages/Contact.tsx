import { useState } from "react";
import { CONFIG_KEYS } from "@shared/sections";
import { Loader2, Mail, MapPin, Send } from "lucide-react";
import { toast } from "sonner";
import { AdSlot } from "@/components/AdSlot";
import { PublicLayout } from "@/components/PublicLayout";
import { SocialLinks } from "@/components/SocialLinks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { configValue } from "@/lib/site";
import { trpc } from "@/lib/trpc";

const EMPTY = { name: "", email: "", subject: "", message: "" };

export default function Contact() {
  const { config } = useSiteConfig();
  const [form, setForm] = useState(EMPTY);

  const contact = trpc.site.contact.useMutation({
    onSuccess: () => {
      toast.success("Mensaje enviado. Le responderemos pronto.");
      setForm(EMPTY);
    },
    onError: error =>
      toast.error(
        error.message.includes("Too")
          ? "Revise los datos del formulario."
          : "No pudimos enviar el mensaje. Intente de nuevo."
      ),
  });

  const update = (key: keyof typeof EMPTY) => (value: string) =>
    setForm(prev => ({ ...prev, [key]: value }));

  return (
    <PublicLayout>
      <div className="container">
        <AdSlot placement="top" className="mt-4" />

        <div className="border-b-2 border-foreground py-6">
          <p className="kicker text-primary">Hablemos</p>
          <h1 className="mt-1 font-serif text-3xl font-bold md:text-[2.7rem]">
            Contacto
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Envienos denuncias, datos para investigaciones, correcciones o
            consultas comerciales. Cada mensaje llega directamente al correo de
            la redacción.
          </p>
        </div>

        <div className="grid gap-10 py-8 lg:grid-cols-[1.6fr_1fr]">
          <form
            className="space-y-5"
            onSubmit={event => {
              event.preventDefault();
              contact.mutate(form);
            }}>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Nombre completo</Label>
                <Input
                  id="name"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={event => update("name")(event.target.value)}
                  placeholder="Su nombre" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Correo electronico</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={form.email}
                  onChange={event => update("email")(event.target.value)}
                  placeholder="correo@ejemplo.com" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="subject">Asunto</Label>
              <Input
                id="subject"
                required
                minLength={3}
                value={form.subject}
                onChange={event => update("subject")(event.target.value)}
                placeholder="Motivo de su mensaje" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="message">Mensaje</Label>
              <Textarea
                id="message"
                required
                minLength={10}
                rows={8}
                value={form.message}
                onChange={event => update("message")(event.target.value)}
                placeholder="Escriba aquí su mensaje, denuncia o consulta." />
              <p className="text-xs text-muted-foreground">
                Minimo 10 caracteres. No comparta datos sensibles de terceros.
              </p>
            </div>

            <Button type="submit" disabled={contact.isPending}>
              {contact.isPending ? <Loader2 className="animate-spin" /> : <Send />}
              Enviar mensaje
            </Button>
          </form>

          <aside className="space-y-7">
            <div className="border border-border bg-muted/30 p-5">
              <h2 className="font-serif text-lg font-bold">Datos de contacto</h2>
              <ul className="mt-3 space-y-3 text-sm text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <a
                    href={`mailto:${configValue(config, CONFIG_KEYS.contactEmail)}`}
                    className="underline underline-offset-2 hover:text-foreground">
                    {configValue(config, CONFIG_KEYS.contactEmail)}
                  </a>
                </li>
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>San Jose, Costa Rica</span>
                </li>
              </ul>
              <div className="mt-5 border-t border-border pt-4">
                <p className="kicker mb-2 text-muted-foreground">Sigaños</p>
                <SocialLinks size="lg" variant="solid" />
              </div>
            </div>

            <AdSlot placement="sidebar" />
          </aside>
        </div>
      </div>
    </PublicLayout>
  );
}

