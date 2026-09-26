import { useEffect, useState } from "react";
import { Loader2, Save, Trash2, UserPlus, UserRound } from "lucide-react";
import { toast } from "sonner";
import { CONFIG_DEFAULTS, type ConfigKey } from "@shared/sections";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";

type FormState = Record<string, string>;

const FIELD_GROUPS: {
  title: string;
  description: string;
  fields: {
    key: ConfigKey;
    label: string;
    hint?: string;
    type?: "text" | "textarea" | "switch" | "number";
    placeholder?: string;
    min?: number;
    max?: number;
  }[];
}[] = [
  {
    title: "Contacto y marca",
    description:
      "El correo de contacto recibe los mensajes del formulario público. Puede cambiarlo cuando quiera.",
    fields: [
      {
        key: "contactEmail",
        label: "Correo de contacto",
        hint: "Destino de los mensajes del formulario público.",
        placeholder: "contacto@patriacr.com",
      },
      {
        key: "siteTagline",
        label: "Lema del sitio",
        placeholder: "Noticias de Costa Rica, verificadas y al dia",
      },
    ],
  },
  {
    title: "Redes sociales",
    description:
      "Se muestran en el encabezado, el pie de página y las notas individuales.",
    fields: [
      {
        key: "whatsappUrl",
        label: "WhatsApp",
        placeholder: "https://wa.me/50600000000",
      },
      {
        key: "facebookUrl",
        label: "Facebook",
        placeholder: "https://facebook.com/patriacr",
      },
      {
        key: "instagramUrl",
        label: "Instagram",
        placeholder: "https://instagram.com/patriacr",
      },
    ],
  },
  {
    title: "Google AdSense",
    description:
      "Mientras Google revisa el sitio, deje «Activar AdSense» apagado: los espacios muestran publicidad de CloudLearningCenter.lat bajo la etiqueta «Publicidad», sin huecos en blanco. Cuando su cuenta diga que patriacr.com esta «Listo», encienda ese interruptor y los espacios con un ID de bloque pasan solos al anuncio real, sin tocar el codigo. Si Google no tiene anuncio para un espacio, ese espacio vuelve por si solo a la publicidad propia.",
    fields: [
      {
        key: "adsenseEnabled",
        label: "Activar AdSense",
        type: "switch",
        hint: "Enciendalo solo cuando AdSense confirme que el sitio esta aprobado. Apagado, todos los espacios usan la publicidad propia.",
      },
      {
        key: "houseAdsEnabled",
        label: "Publicidad propia (CloudLearningCenter.lat)",
        type: "switch",
        hint: "Activo: los espacios sin anuncio de Google muestran las creatividades de CloudLearningCenter.lat. Apagado: queda el marco con la etiqueta «Publicidad», sin anuncio.",
      },
      {
        key: "adsenseClientId",
        label: "ID de cliente",
        placeholder: "ca-pub-XXXXXXXXXXXXXXXX",
      },
      {
        key: "adsenseSlotTop",
        label: "Bloque superior (banner)",
        placeholder: "1234567890",
      },
      {
        key: "adsenseSlotSidebar",
        label: "Bloque lateral",
        placeholder: "1234567890",
      },
      {
        key: "adsenseSlotInContent",
        label: "Bloque dentro de la nota (in-article)",
        placeholder: "1234567890",
      },
      {
        key: "adsenseSlotHomeMid",
        label: "Bloque entre bloques (portada y secciones)",
        placeholder: "1234567890",
      },
    ],
  },
  {
    title: "Popup de suscripción",
    description:
      "Aparece al entrar al sitio y guarda los correos en la base de suscriptores.",
    fields: [
      { key: "popupEnabled", label: "Mostrar popup", type: "switch" },
      { key: "popupTitle", label: "Título" },
      { key: "popupSubtitle", label: "Texto", type: "textarea" },
    ],
  },
  {
    title: "Bloque promociónal (CloudLearningCenter.lat)",
    description: "Espacio destacado en la portada.",
    fields: [
      { key: "promoEnabled", label: "Mostrar bloque", type: "switch" },
      { key: "promoTitle", label: "Título" },
      { key: "promoDescription", label: "Descripción", type: "textarea" },
      { key: "promoUrl", label: "Enlace" },
      { key: "promoCta", label: "Texto del botón" },
      { key: "promoImageUrl", label: "URL de la imagen" },
    ],
  },
  {
    title: "Automatización",
    description: "Control general de la redacción automática.",
    fields: [
      {
        key: "automationEnabled",
        label: "Automatización activa",
        type: "switch",
      },
      {
        key: "autoPublish",
        label: "Publicar de inmediato",
        type: "switch",
        hint: "Activo: la nota se publica al instante si cita un medio de la lista de fuentes confiables; si no, queda en la cola de revisión. Apagado: todas las notas esperan aprobación manual.",
      },
      {
        key: "automationPerSection",
        label: "Notas por sección en cada turno",
        hint: "Recomendado: 3",
      },
    ],
  },
  {
    title: "Vigencia de las noticias",
    description:
      "Define cuántos días permanece una nota visible. Al vencer el plazo la nota sale de la portada o de su sección, pero nunca se elimina: pasa al archivo público «Noticias Pasadas» del pie de página.",
    fields: [
      {
        key: "homeExpiryDays",
        label: "Días visible en la portada",
        hint: "Por defecto 2 días.",
        type: "number",
        min: 1,
        max: 365,
        placeholder: "2",
      },
      {
        key: "sectionExpiryDays",
        label: "Días visible en la sección",
        hint: "Por defecto 7 días. Al vencer, la nota se lista en Noticias Pasadas.",
        type: "number",
        min: 1,
        max: 365,
        placeholder: "7",
      },
    ],
  },
];

export default function Settings() {
  const utils = trpc.useUtils();
  const { data: config, isLoading } = trpc.admin.config.useQuery();
  const { data: teamMembers = [], isLoading: isTeamLoading } =
    trpc.admin.teamMembers.useQuery();
  const [form, setForm] = useState<FormState>({});
  const [newEditorEmail, setNewEditorEmail] = useState("");

  useEffect(() => {
    if (config) setForm({ ...CONFIG_DEFAULTS, ...config });
  }, [config]);

  const updateConfig = trpc.admin.updateConfig.useMutation({
    onSuccess: () => {
      utils.admin.config.invalidate();
      utils.site.config.invalidate();
      toast.success("Configuración guardada");
    },
    onError: error => toast.error(error.message || "No se pudo guardar"),
  });

  const setField = (key: string, value: string) =>
    setForm(current => ({ ...current, [key]: value }));

  const refreshTeam = () => {
    utils.admin.teamMembers.invalidate();
    utils.admin.editorialAssignees.invalidate();
  };

  const addTeamMember = trpc.admin.addTeamMember.useMutation({
    onSuccess: ({ email }) => {
      setNewEditorEmail("");
      refreshTeam();
      toast.success(
        `${email} ya puede ingresar con Manus y verá solo sus notas asignadas`
      );
    },
    onError: error =>
      toast.error(error.message || "No se pudo agregar el correo"),
  });

  const removeTeamMember = trpc.admin.removeTeamMember.useMutation({
    onSuccess: () => {
      refreshTeam();
      toast.success("Acceso editorial retirado");
    },
    onError: error =>
      toast.error(error.message || "No se pudo retirar el acceso"),
  });

  const addEditor = () => {
    const email = newEditorEmail.trim();
    if (!email) {
      toast.error("Escriba el correo de la persona");
      return;
    }
    addTeamMember.mutate({ email });
  };

  const save = () => updateConfig.mutate(form);

  if (isLoading) {
    return (
      <AdminShell title="Configuración">
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      title="Configuración del sitio"
      description="Todo lo editable del portal: correo de contacto, redes, AdSense, popup, promoción y automatización."
      actions={
        <Button size="sm" disabled={updateConfig.isPending} onClick={save}>
          {updateConfig.isPending ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Save />
          )}
          Guardar cambios
        </Button>
      }
    >
      <div className="space-y-6">
        {FIELD_GROUPS.map(group => (
          <section key={group.title} className="clc-panel p-5">
            <h2 className="clc-title text-lg">{group.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {group.description}
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {group.fields.map(field => {
                const value = form[field.key] ?? "";
                if (field.type === "switch") {
                  return (
                    <label
                      key={field.key}
                      className="flex items-center justify-between gap-4 border border-border px-3 py-2.5 text-sm sm:col-span-2"
                    >
                      <span>
                        {field.label}
                        {field.hint && (
                          <span className="block text-xs text-muted-foreground">
                            {field.hint}
                          </span>
                        )}
                      </span>
                      <Switch
                        checked={value === "true"}
                        onCheckedChange={checked =>
                          setField(field.key, checked ? "true" : "false")
                        }
                      />
                    </label>
                  );
                }
                if (field.type === "textarea") {
                  return (
                    <div key={field.key} className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor={field.key}>{field.label}</Label>
                      <Textarea
                        id={field.key}
                        rows={3}
                        value={value}
                        placeholder={field.placeholder}
                        onChange={event =>
                          setField(field.key, event.target.value)
                        }
                      />
                      {field.hint && (
                        <p className="text-xs text-muted-foreground">
                          {field.hint}
                        </p>
                      )}
                    </div>
                  );
                }
                return (
                  <div key={field.key} className="space-y-1.5">
                    <Label htmlFor={field.key}>{field.label}</Label>
                    <Input
                      id={field.key}
                      type={field.type === "number" ? "number" : "text"}
                      min={field.min}
                      max={field.max}
                      value={value}
                      placeholder={field.placeholder}
                      onChange={event =>
                        setField(field.key, event.target.value)
                      }
                    />
                    {field.hint && (
                      <p className="text-xs text-muted-foreground">
                        {field.hint}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        <section className="clc-panel p-5">
          <h2 className="clc-title text-lg">Equipo editorial</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Agregue el correo de cada persona que trabajará notas. Al ingresar
            con su cuenta de Manus, verá exclusivamente las notas que usted le
            asigne; no tendrá acceso a la cola general, ajustes ni publicación.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Input
              type="email"
              value={newEditorEmail}
              placeholder="nombre@correo.com"
              aria-label="Correo del nuevo editor"
              onChange={event => setNewEditorEmail(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addEditor();
                }
              }}
            />
            <Button
              type="button"
              className="shrink-0"
              disabled={addTeamMember.isPending}
              onClick={addEditor}
            >
              {addTeamMember.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <UserPlus />
              )}
              Agregar editor
            </Button>
          </div>
          <div className="mt-4 divide-y divide-border border-y border-border">
            {isTeamLoading ? (
              <div className="flex items-center gap-2 px-3 py-5 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando equipo...
              </div>
            ) : teamMembers.length === 0 ? (
              <p className="px-3 py-5 text-sm text-muted-foreground">
                Aún no hay correos editoriales registrados.
              </p>
            ) : (
              teamMembers.map(member => (
                <div
                  key={member.email}
                  className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {member.name || member.email}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {member.email}
                      </p>
                    </div>
                  </div>
                  {member.role === "admin" ? (
                    <span className="text-xs font-medium text-muted-foreground">
                      Administrador
                    </span>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={removeTeamMember.isPending}
                      onClick={() =>
                        removeTeamMember.mutate({ email: member.email })
                      }
                    >
                      <Trash2 />
                      Retirar
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <div className="flex justify-end">
          <Button disabled={updateConfig.isPending} onClick={save}>
            {updateConfig.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Save />
            )}
            Guardar cambios
          </Button>
        </div>
      </div>
    </AdminShell>
  );
}
