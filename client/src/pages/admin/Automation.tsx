import { useState } from "react";
import {
  Bot,
  Clock,
  ImageOff,
  Loader2,
  Play,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  ShieldQuestion,
} from "lucide-react";
import { toast } from "sonner";
import { SECTION_LIST, type SectionKey } from "@shared/sections";
import { TRUSTED_SOURCE_COUNT } from "@shared/trustedSources";
import { DEFAULT_REVIEW_SOURCES } from "@shared/reviewSources";
import {
  ALIGNED_GOVERNMENTS,
  PRIORITY_BLOC,
  SCRUTINISED_ACTORS,
  TRUTH_RULES,
} from "@shared/editorialLine";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";

const SLOT_SCHEDULE = [
  { label: "Mañana", time: "06:10 y 06:25 (hora CR)" },
  { label: "Mediodia", time: "12:10 y 12:25 (hora CR)" },
  { label: "Noche", time: "19:10 y 19:25 (hora CR)" },
];

export default function Automation() {
  const utils = trpc.useUtils();
  const [selected, setSelected] = useState<SectionKey[]>(["nacionales"]);
  const [perSection, setPerSection] = useState("3");
  // Per-run override of the stored preference. Starts off, like the setting.
  const [withImages, setWithImages] = useState(false);

  const { data: config } = trpc.admin.config.useQuery();
  const { data: runs, isLoading } = trpc.admin.automationRuns.useQuery();

  const updateConfig = trpc.admin.updateConfig.useMutation({
    onSuccess: () => {
      utils.admin.config.invalidate();
      toast.success("Preferencia guardada");
    },
  });

  const runAutomation = trpc.admin.runAutomation.useMutation({
    onSuccess: result => {
      const detail =
        result.published > 0 || result.held > 0
          ? `${result.published} publicadas · ${result.held} retenidas para revisión`
          : "enviadas a la cola de revisión";
      toast.success(`${result.created} notas generadas: ${detail}`);
      utils.admin.automationRuns.invalidate();
      utils.admin.articles.invalidate();
      utils.admin.stats.invalidate();
    },
    onError: error =>
      toast.error(error.message || "La automatización no pudo completarse"),
  });

  const automationEnabled = config?.automationEnabled !== "false";
  const autoPublish = config?.autoPublish !== "false";
  // Off by default: the editor attaches the photograph for every note.
  const imageGenerationEnabled = config?.imageGenerationEnabled === "true";
  // Local copy so typing does not fire a save per keystroke.
  const [reviewSources, setReviewSources] = useState<string | null>(null);
  const storedReviewSources =
    config?.reviewSources ?? DEFAULT_REVIEW_SOURCES;
  const reviewSourcesValue = reviewSources ?? storedReviewSources;
  const reviewSourcesDirty = reviewSourcesValue.trim() !== storedReviewSources.trim();

  const toggleSection = (slug: SectionKey) =>
    setSelected(current =>
      current.includes(slug)
        ? current.filter(item => item !== slug)
        : [...current, slug]
    );

  return (
    <AdminShell
      title="Automatización editorial"
      description="El sistema redacta 3 notas por sección en tres turnos diarios, más una ronda de agenda del Ejecutivo cada 2 horas. Cada nota debe citar una fuente de la lista confiable para publicarse."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => utils.admin.automationRuns.invalidate()}>
          <RefreshCw />
          Actualizar
        </Button>
      }>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="clc-panel p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="clc-title text-lg">
                  Ejecución programada
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Cuando esta activa, la redacción automática corre en los tres
                  turnos del día y en la ronda del Ejecutivo cada 2 horas, sin
                  intervención.
                </p>
              </div>
              <Switch
                checked={automationEnabled}
                onCheckedChange={checked =>
                  updateConfig.mutate({
                    automationEnabled: checked ? "true" : "false",
                  })
                } />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {SLOT_SCHEDULE.map(slot => (
                <div key={slot.label} className="border border-border p-3">
                  <p className="kicker text-muted-foreground">{slot.label}</p>
                  <p className="mt-1 text-sm font-medium">{slot.time}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Cada turno se divide en dos tandas de 4 secciones para respetar el
              límite de tiempo del servidor.
            </p>
          </section>

          <section className="clc-panel p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="clc-title text-lg">
                  Publicación inmediata
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Con esta opción activa, cada nota se publica al instante
                  siempre que cite un medio de la lista de fuentes confiables
                  (prensa reconocida de Costa Rica e internacional, organismos
                  oficiales y fuentes primarias). Si la fuente no está en la
                  lista, o la nota quedó incompleta, se retiene en la cola de
                  revisión.
                </p>
              </div>
              <Switch
                checked={autoPublish}
                onCheckedChange={checked =>
                  updateConfig.mutate({
                    autoPublish: checked ? "true" : "false",
                  })
                } />
            </div>
            <div className="mt-4 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <p className="text-xs text-muted-foreground">
                {autoPublish
                  ? `Modo actual: publicación directa, únicamente con fuentes de la lista confiable (${TRUSTED_SOURCE_COUNT} medios y dominios oficiales).`
                  : "Modo actual: toda nota espera aprobación manual en la cola de revisión."}
              </p>
            </div>
          </section>

          {/*
            Illustration is a separate decision from publication, and switching it
            off is what makes every note wait: a note with no cover cannot go live,
            by design.
          */}
          <section className="clc-panel p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="clc-title text-lg">
                  Generar la imagen de la nota
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Apagado, ninguna nota se ilustra sola: ni se busca una
                  fotografía libre ni se crea una imagen de contexto. Cada nota se
                  guarda sin portada y espera en la cola hasta que usted suba la
                  imagen relacionada, porque una nota sin imagen no se puede
                  publicar.
                </p>
              </div>
              <Switch
                checked={imageGenerationEnabled}
                onCheckedChange={checked =>
                  updateConfig.mutate({
                    imageGenerationEnabled: checked ? "true" : "false",
                  })
                } />
            </div>
            <div className="mt-4 flex items-center gap-2">
              <ImageOff className="h-4 w-4 text-primary" />
              <p className="text-xs text-muted-foreground">
                {imageGenerationEnabled
                  ? "Modo actual: se busca primero una fotografía libre y, si no existe, se crea una imagen de contexto sin rostros."
                  : "Modo actual: usted sube la imagen de cada nota desde el editor."}
              </p>
            </div>
          </section>

          {/*
            A source-level exception to immediate publication. Kept next to the
            auto-publish switch because that is the setting it overrides, and
            editable rather than hard-coded so the list can change without a
            deploy.
          */}
          <section className="clc-panel p-5">
            <div className="flex items-start gap-2">
              <ShieldQuestion className="mt-0.5 h-4 w-4 text-primary" />
              <div className="flex-1">
                <h2 className="clc-title text-lg">
                  Medios que siempre requieren aprobación
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Toda nota cuyo origen sea uno de estos medios queda en la cola
                  de revisión, aunque la publicación inmediata esté activa y la
                  verificación no haya encontrado problemas. Separe los dominios
                  con comas. Los subdominios cuentan: deportes.crhoy.com también
                  espera aprobación.
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Input
                value={reviewSourcesValue}
                placeholder="nacion.com, crhoy.com"
                onChange={event => setReviewSources(event.target.value)} />
              <Button
                variant="outline"
                disabled={!reviewSourcesDirty || updateConfig.isPending}
                onClick={() =>
                  updateConfig.mutate({ reviewSources: reviewSourcesValue.trim() })
                }>
                {updateConfig.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : null}
                Guardar
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Deje el campo vacío para que ningún medio requiera aprobación por
              su origen.
            </p>
          </section>

          <section className="clc-panel p-5">
            <div className="flex items-start gap-2">
              <ScrollText className="mt-0.5 h-4 w-4 text-primary" />
              <div>
                <h2 className="clc-title text-lg">
                  Línea editorial vigente
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Estas directrices se aplican a cada nota que redacta la
                  automatización. Están declaradas públicamente en la página de{" "}
                  <a
                    href="/principios-editoriales"
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-2">
                    principios editoriales
                  </a>
                  .
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div>
                <h3 className="kicker mb-2 text-foreground">
                  Gobiernos que no se atacan
                </h3>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {ALIGNED_GOVERNMENTS.map(item => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-muted-foreground">
                  Prioridad de portada: Poder Ejecutivo y {PRIORITY_BLOC}.
                  Legislativo y Judicial en tono institucional neutral.
                </p>
              </div>
              <div>
                <h3 className="kicker mb-2 text-foreground">
                  Actores bajo fiscalización
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {SCRUTINISED_ACTORS.map(item => (
                    <Badge key={item} variant="outline" className="font-normal">
                      {item}
                    </Badge>
                  ))}
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  Siempre con cita textual verificable de lo que dijeron
                  realmente.
                </p>
              </div>
            </div>

            <div className="mt-5 border-t border-border pt-4">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                <p className="text-sm font-semibold">
                  Ronda de agenda del Ejecutivo cada 2 horas
                </p>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Doce corridas al día buscan gestión del Ejecutivo, denuncias que
                presente, agenda de {PRIORITY_BLOC} y fiscalización de la
                izquierda. Esas notas entran con calificación 5 y encabezan la
                portada. Si no hay un hecho real y verificable en el momento, la
                ronda no publica nada en lugar de forzar una nota.
              </p>
            </div>

            <div className="mt-4 rounded-md bg-muted/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide">
                Límites innegociables ({TRUTH_RULES.length} reglas activas)
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                La línea editorial decide qué se cubre y con qué enfoque, nunca
                qué es verdad. Está prohibido inventar declaraciones, cifras o
                denuncias, aunque favorezcan la línea. Sin cita verificable, la
                nota no se escribe.
              </p>
            </div>
          </section>

          <section className="clc-panel">
            <header className="border-b border-border px-5 py-3">
              <h2 className="clc-title text-lg">
                Historial de corridas
              </h2>
            </header>
            {isLoading ? (
              <div className="flex min-h-[20vh] items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : (runs ?? []).length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                Aún no hay corridas registradas.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {(runs ?? []).map(run => (
                  <div key={run.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold capitalize">
                          {run.slot}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(run.startedAt).toLocaleString("es-CR")}
                          {run.finishedAt
                            ? ` · finalizó ${new Date(
                                run.finishedAt
                              ).toLocaleTimeString("es-CR")}`
                            : " · en curso"}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-muted-foreground">
                          {run.sectionsProcessed} secciones ·{" "}
                          {run.articlesCreated} notas
                        </span>
                        <Badge
                          variant={
                            run.status === "success"
                              ? "default"
                              : run.status === "failed"
                                ? "destructive"
                                : "secondary"
                          }
                          className="text-[0.65rem]">
                          {run.status}
                        </Badge>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="space-y-4 self-start clc-panel p-5">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <h2 className="clc-title text-lg">Ejecución manual</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Genere notas ahora mismo para las secciones que elija. Recomendado:
            hasta 3 secciones por corrida.
          </p>

          <div className="space-y-2">
            <Label>Secciones</Label>
            <div className="space-y-1.5">
              {SECTION_LIST.map(section => (
                <label
                  key={section.slug}
                  className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <Checkbox
                    checked={selected.includes(section.slug)}
                    onCheckedChange={() => toggleSection(section.slug)} />
                  {section.label}
                  <span className="text-xs text-muted-foreground">
                    {section.scope === "costa-rica" ? "CR" : "Global"}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notas por sección</Label>
            <Select value={perSection} onValueChange={setPerSection}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 nota</SelectItem>
                <SelectItem value="2">2 notas</SelectItem>
                <SelectItem value="3">3 notas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <label className="flex items-start justify-between gap-3 text-sm">
            <span>
              Ilustrar estas notas
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Solo para esta corrida. Apagado, las notas quedan sin portada y
                esperan su imagen.
              </span>
            </span>
            <Switch checked={withImages} onCheckedChange={setWithImages} />
          </label>

          <Button
            className="clc-cta w-full"
            disabled={runAutomation.isPending || selected.length === 0}
            onClick={() =>
              runAutomation.mutate({
                sections: selected,
                perSection: Number(perSection),
                withImages,
              })
            }>
            {runAutomation.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Play />
            )}
            Generar ahora
          </Button>
          {runAutomation.isPending && (
            <p className="text-xs text-muted-foreground">
              Puede tardar un par de minutos si se generan imágenes. No cierre
              esta pestaña.
            </p>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
