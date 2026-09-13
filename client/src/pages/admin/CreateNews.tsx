/**
 * `/crearnoticia` — the manual news desk.
 *
 * The page is split into the two sections the editor asked for, and the split is
 * the whole point of the design:
 *
 *   Section 1 (FUENTE) is evidence. The link, the screenshot of the original
 *   article and the video of the report all go here. This material is read for
 *   its facts and then discarded — none of it is ever published. The UI says so
 *   at every step, because an editor who mixes the two would put a screenshot of
 *   a competitor's page on the front page of PatriaCR.
 *
 *   Section 2 (MEDIOS A PUBLICAR) is what readers will see. Every image dropped
 *   here is checked for being a screen capture before it can be used.
 *
 * The link is always the preferred input: it yields the full article text, the
 * outlet domain and the publication date, so the draft is far better than what
 * OCR of a screenshot can give.
 */

import { useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  AlertTriangle,
  BadgeCheck,
  Camera,
  CheckCircle2,
  FileText,
  Film,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { SECTION_LIST, type SectionKey } from "@shared/sections";
import { AdminShell } from "@/components/admin/AdminShell";
import { RatingPicker } from "@/components/admin/RatingPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Checkbox } from "@/components/ui/checkbox";

type Verdict = {
  isScreenshot: boolean;
  confidence: number;
  reason: string;
  via: "filename" | "vision" | "unavailable";
};

type UploadedFile = {
  url: string;
  fileName: string;
  aceptada: boolean;
  revision: Verdict | null;
};

type DraftState = {
  title: string;
  description: string;
  body: string;
  section: SectionKey;
  rating: number;
  tags: string;
  sourceName: string;
  sourceUrl: string;
  relatedSocialUrl: string;
  imagePrompt: string;
  people: string[];
};

/** What the source material showed, and whether it can seed a cover image. */
type SceneState = {
  descripcion: string;
  disponible: boolean;
  motivo: string;
};

const readAsBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
    reader.readAsDataURL(file);
  });

/** A titled panel with a coloured rail, used for the two upload sections. */
function Panel({
  tone,
  icon,
  title,
  subtitle,
  children,
}: {
  tone: "evidence" | "publish";
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const rail =
    tone === "evidence" ? "bg-amber-500" : "bg-emerald-600";
  const tint =
    tone === "evidence"
      ? "bg-amber-50/60 dark:bg-amber-950/20"
      : "bg-emerald-50/60 dark:bg-emerald-950/20";
  return (
    <section className="relative overflow-hidden border border-border bg-background">
      <span className={`absolute left-0 top-0 h-full w-1 ${rail}`} aria-hidden />
      <header className={`flex items-start gap-3 border-b border-border px-5 py-4 pl-6 ${tint}`}>
        <span className="mt-0.5 shrink-0 text-foreground/70">{icon}</span>
        <div className="min-w-0">
          <h2 className="font-serif text-lg leading-tight">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
      </header>
      <div className="space-y-5 px-5 py-5 pl-6">{children}</div>
    </section>
  );
}

/** File picker row with a live filename + optional removal. */
function FileRow({
  label,
  hint,
  accept,
  value,
  busy,
  onPick,
  onClear,
  icon,
}: {
  label: string;
  hint: string;
  accept: string;
  value: UploadedFile | null;
  busy: boolean;
  onPick: (file: File) => void;
  onClear: () => void;
  icon: React.ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div>
      <Label className="flex items-center gap-2">
        {icon}
        {label}
      </Label>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={event => {
            const file = event.target.files?.[0];
            if (file) onPick(file);
            event.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="bg-background"
        >
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Upload className="mr-2 h-4 w-4" />
          )}
          {value ? "Cambiar archivo" : "Elegir archivo"}
        </Button>
        {value ? (
          <>
            <span className="max-w-[16rem] truncate text-xs text-muted-foreground">
              {value.fileName}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClear}
              className="text-muted-foreground"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}

function VerdictNote({ verdict }: { verdict: Verdict }) {
  if (verdict.isScreenshot) {
    return (
      <p className="mt-2 flex items-start gap-2 border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong>Rechazada:</strong> {verdict.reason} Suba una fotografía real
          del hecho; el pantallazo nunca se publica.
        </span>
      </p>
    );
  }
  if (verdict.via === "unavailable") {
    return (
      <p className="mt-2 flex items-start gap-2 border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{verdict.reason}</span>
      </p>
    );
  }
  return (
    <p className="mt-2 flex items-start gap-2 border border-emerald-600/40 bg-emerald-600/10 p-3 text-sm text-emerald-800 dark:text-emerald-300">
      <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        Verificada: no es un pantallazo ({verdict.confidence}% de confianza).
        {" "}
        {verdict.reason}
      </span>
    </p>
  );
}

export default function CreateNews() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  // Section 1 — evidence about the source.
  const [link, setLink] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [sourceShot, setSourceShot] = useState<UploadedFile | null>(null);
  const [sourceVideo, setSourceVideo] = useState<UploadedFile | null>(null);

  // Section 2 — media that will be published.
  const [coverImage, setCoverImage] = useState<UploadedFile | null>(null);
  const [publishVideo, setPublishVideo] = useState<UploadedFile | null>(null);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [preferredSection, setPreferredSection] = useState<SectionKey | "auto">(
    "auto"
  );
  const [factsUsed, setFactsUsed] = useState("");
  const [sourceKind, setSourceKind] = useState<string>("");
  /** Scene the source material showed, offered as a basis for the cover. */
  const [scene, setScene] = useState<SceneState | null>(null);
  /** Editor asked for the cover to recreate that scene. */
  const [generateFromScene, setGenerateFromScene] = useState(false);

  const upload = trpc.crearNoticia.subirArchivo.useMutation();
  const extract = trpc.crearNoticia.extraer.useMutation();
  const publish = trpc.crearNoticia.publicar.useMutation();

  const pickFile = async (
    file: File,
    purpose:
      | "fuente-imagen"
      | "fuente-video"
      | "publicar-imagen"
      | "publicar-video",
    apply: (value: UploadedFile) => void
  ) => {
    setBusyKey(purpose);
    try {
      const data = await readAsBase64(file);
      const result = await upload.mutateAsync({
        purpose,
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        data,
      });
      apply(result as UploadedFile);
      if (purpose === "publicar-imagen" && !result.aceptada) {
        toast.error("La imagen parece un pantallazo y no se puede publicar");
      } else {
        toast.success("Archivo cargado");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo subir el archivo"
      );
    } finally {
      setBusyKey(null);
    }
  };

  const canExtract = useMemo(
    () =>
      Boolean(
        link.trim() || sourceShot || sourceVideo || pastedText.trim()
      ),
    [link, sourceShot, sourceVideo, pastedText]
  );

  const runExtract = async () => {
    try {
      const result = await extract.mutateAsync({
        link: link.trim() || undefined,
        screenshotUrl: sourceShot?.url,
        videoUrl: sourceVideo?.url,
        pastedText: pastedText.trim() || undefined,
        section: preferredSection === "auto" ? undefined : preferredSection,
      });
      setDraft({
        title: result.draft.title,
        description: result.draft.description,
        body: result.draft.body,
        section: result.draft.section as SectionKey,
        rating: result.draft.rating,
        tags: result.draft.tags.join(", "),
        sourceName: result.fuente.sourceName,
        sourceUrl: result.fuente.sourceUrl,
        relatedSocialUrl: "",
        imagePrompt: result.draft.imagePrompt,
        people: result.draft.people,
      });
      setFactsUsed(result.fuente.facts);
      setSourceKind(result.fuente.kind);
      setScene(result.escena);
      // Offer the scene cover by default when the source showed something
      // recreatable and the editor has not supplied an image of their own.
      setGenerateFromScene(result.escena.disponible && !coverImage);
      if (result.aviso) toast.warning(result.aviso);
      toast.success("Borrador listo. Revíselo antes de publicar.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo leer el material de la fuente"
      );
    }
  };

  const patch = (value: Partial<DraftState>) =>
    setDraft(prev => (prev ? { ...prev, ...value } : prev));

  const coverBlocked = Boolean(coverImage && !coverImage.aceptada);

  /**
   * The scene cover only applies when there is no usable image of the editor's
   * own: an uploaded photograph always outranks a generated recreation.
   */
  const useSceneCover = Boolean(
    generateFromScene &&
      scene?.disponible &&
      !(coverImage && coverImage.aceptada)
  );

  const submit = async (goLive: boolean) => {
    if (!draft) return;
    if (coverBlocked) {
      toast.error(
        "Quite la imagen rechazada antes de publicar: los pantallazos no se publican"
      );
      return;
    }
    try {
      const result = await publish.mutateAsync({
        title: draft.title,
        description: draft.description,
        body: draft.body,
        section: draft.section,
        rating: draft.rating,
        tags: draft.tags || undefined,
        sourceName: draft.sourceName || undefined,
        sourceUrl: draft.sourceUrl || undefined,
        imageUrl: coverImage?.url,
        imageFileName: coverImage?.fileName,
        videoUrl: publishVideo?.url,
        relatedSocialUrl: draft.relatedSocialUrl || undefined,
        imagePrompt: draft.imagePrompt || undefined,
        generarDesdeEscena: useSceneCover,
        escena: scene?.descripcion || undefined,
        people: draft.people,
        publicar: goLive,
      });
      utils.admin.articles.invalidate();
      utils.admin.stats.invalidate();
      utils.site.invalidate();
      // The server may hold a note the editor asked to publish — no cover, or an
      // outlet that always needs approval. Reporting "publicada" then would send
      // them to a page that is not public.
      const live = result.status === "published";
      if (live) {
        toast.success("Nota publicada");
      } else if (result.heldForImage) {
        toast.success(
          "Nota guardada en la cola: suba la imagen relacionada para publicarla."
        );
      } else {
        toast.success("Nota guardada en la cola de revisión");
      }
      navigate(live ? `/noticia/${result.slug}` : "/dashboard/revision");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo publicar la nota"
      );
    }
  };

  return (
    <AdminShell
      title="Crear noticia"
      description="Aporte el material de la fuente, revise el borrador y publique."
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel
          tone="evidence"
          icon={<FileText className="h-5 w-5" />}
          title="1. Material de la fuente"
          subtitle="Solo para leer los hechos. Este material NUNCA se publica ni se usa como portada."
        >
          <div>
            <Label htmlFor="cn-link" className="flex items-center gap-2">
              <Link2 className="h-4 w-4" />
              Enlace de la noticia
              <span className="ml-1 border border-emerald-600/40 bg-emerald-600/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                primera opción
              </span>
            </Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Siempre se intenta primero: da el texto completo, el medio y la
              fecha de publicación.
            </p>
            <Input
              id="cn-link"
              value={link}
              onChange={event => setLink(event.target.value)}
              placeholder="https://www.crhoy.com/..."
              className="mt-2"
            />
          </div>

          <FileRow
            label="Pantallazo de la noticia"
            hint="Se lee por OCR para obtener los hechos cuando el enlace no abre. No se publica."
            accept="image/*"
            value={sourceShot}
            busy={busyKey === "fuente-imagen"}
            onPick={file => pickFile(file, "fuente-imagen", setSourceShot)}
            onClear={() => setSourceShot(null)}
            icon={<Camera className="h-4 w-4" />}
          />
          {sourceShot ? (
            <img
              src={sourceShot.url}
              alt="Pantallazo de la fuente"
              className="max-h-48 w-auto border border-border object-contain"
            />
          ) : null}

          <FileRow
            label="Video de la noticia"
            hint="Se transcribe para obtener los hechos. No se publica."
            accept="video/*"
            value={sourceVideo}
            busy={busyKey === "fuente-video"}
            onPick={file => pickFile(file, "fuente-video", setSourceVideo)}
            onClear={() => setSourceVideo(null)}
            icon={<Film className="h-4 w-4" />}
          />

          <div>
            <Label htmlFor="cn-text">Texto pegado (opcional)</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Último recurso cuando el enlace está bloqueado y no hay pantallazo.
            </p>
            <Textarea
              id="cn-text"
              value={pastedText}
              onChange={event => setPastedText(event.target.value)}
              rows={4}
              placeholder="Pegue aquí el texto de la nota original..."
              className="mt-2"
            />
          </div>

          <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
            <div className="min-w-[12rem]">
              <Label>Sección sugerida</Label>
              <Select
                value={preferredSection}
                onValueChange={value =>
                  setPreferredSection(value as SectionKey | "auto")
                }
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Detectar automáticamente</SelectItem>
                  {SECTION_LIST.map(section => (
                    <SelectItem key={section.slug} value={section.slug}>
                      {section.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={runExtract}
                disabled={!canExtract || extract.isPending}
              >
                {extract.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="mr-2 h-4 w-4" />
                )}
                {draft ? "Rehacer borrador" : "Leer fuente y redactar"}
              </Button>
            </div>
          </div>
        </Panel>

        <Panel
          tone="publish"
          icon={<ImagePlus className="h-5 w-5" />}
          title="2. Medios a publicar"
          subtitle="Esto sí lo ven los lectores. Toda imagen se revisa para descartar pantallazos."
        >
          <FileRow
            label="Imagen a publicar (portada)"
            hint="Fotografía real del hecho o material propio. Se verifica automáticamente que no sea una captura de pantalla."
            accept="image/*"
            value={coverImage}
            busy={busyKey === "publicar-imagen"}
            onPick={file => pickFile(file, "publicar-imagen", setCoverImage)}
            onClear={() => setCoverImage(null)}
            icon={<ImagePlus className="h-4 w-4" />}
          />
          {coverImage ? (
            <div>
              <img
                src={coverImage.url}
                alt="Imagen a publicar"
                className={`max-h-56 w-auto border object-contain ${
                  coverImage.aceptada
                    ? "border-emerald-600/50"
                    : "border-destructive"
                }`}
              />
              {coverImage.revision ? (
                <VerdictNote verdict={coverImage.revision} />
              ) : null}
            </div>
          ) : (
            <p className="border border-dashed border-primary/50 bg-primary/5 p-4 text-sm">
              <span className="font-semibold">Falta la imagen de la nota.</span>{" "}
              <span className="text-muted-foreground">
                PatriaCR ya no ilustra las notas por su cuenta: suba la imagen
                relacionada. Sin ella la nota se guarda y espera en la cola de
                revisión en lugar de publicarse. Nunca un pantallazo.
              </span>
            </p>
          )}

          {/*
            Scene-based cover. Offered right below the upload slot because it is
            the alternative to uploading: recreate what the source showed instead
            of illustrating the headline in the abstract. Never a copy of the
            capture — the prompt forbids interface chrome and faces.
          */}
          <div
            className={`border p-3 ${
              useSceneCover
                ? "border-emerald-600/50 bg-emerald-950/10"
                : "border-border bg-muted/20"
            }`}
          >
            <label className="flex cursor-pointer items-start gap-3">
              <Checkbox
                className="mt-0.5"
                checked={generateFromScene}
                disabled={!scene?.disponible || Boolean(coverImage?.aceptada)}
                onCheckedChange={value => setGenerateFromScene(value === true)}
              />
              <span className="text-sm">
                <span className="flex items-center gap-2 font-medium">
                  <Sparkles className="h-4 w-4" />
                  Crear imagen parecida a la del pantallazo
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Genera una fotografía original que recrea el lugar, la hora y
                  el clima que mostraba la fuente. No copia la captura: sin
                  interfaz, sin rótulos y sin rostros identificables.
                </span>
              </span>
            </label>

            {!draft ? (
              <p className="mt-2 pl-7 text-xs text-muted-foreground">
                Disponible después de leer la fuente.
              </p>
            ) : !scene?.disponible ? (
              <p className="mt-2 flex items-start gap-2 pl-7 text-xs text-muted-foreground">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {scene?.motivo ??
                  "El material no aportó una escena que se pueda recrear."}
              </p>
            ) : coverImage?.aceptada ? (
              <p className="mt-2 pl-7 text-xs text-muted-foreground">
                Su imagen verificada tiene prioridad. Quítela si prefiere la
                imagen generada.
              </p>
            ) : (
              <details className="mt-2 pl-7">
                <summary className="cursor-pointer text-xs text-muted-foreground">
                  Ver la escena que se recreará
                </summary>
                <p className="mt-2 text-xs text-muted-foreground">
                  {scene.descripcion}
                </p>
              </details>
            )}
          </div>

          <FileRow
            label="Video a publicar (opcional)"
            hint="Se muestra dentro de la nota publicada."
            accept="video/*"
            value={publishVideo}
            busy={busyKey === "publicar-video"}
            onPick={file => pickFile(file, "publicar-video", setPublishVideo)}
            onClear={() => setPublishVideo(null)}
            icon={<Video className="h-4 w-4" />}
          />
          {publishVideo ? (
            <video
              src={publishVideo.url}
              controls
              className="max-h-56 w-full border border-border bg-black"
            />
          ) : null}

          <div>
            <Label htmlFor="cn-related-social" className="flex items-center gap-2">
              <Link2 className="h-4 w-4" />
              Publicación relacionada (opcional)
            </Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Pegue un enlace público de Facebook o un post o reel público de Instagram para mostrarlo dentro de la nota.
            </p>
            <Input
              id="cn-related-social"
              value={draft?.relatedSocialUrl ?? ""}
              disabled={!draft}
              onChange={event => patch({ relatedSocialUrl: event.target.value })}
              placeholder="https://www.instagram.com/p/..."
              className="mt-2"
            />
          </div>
        </Panel>
      </div>

      {draft ? (
        <section className="mt-6 border border-border bg-background">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-5 py-4">
            <div>
              <h2 className="font-serif text-lg leading-tight">
                3. Vista previa editable
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Redactado a partir de {sourceKind === "link" ? "el enlace" : null}
                {sourceKind === "screenshot" ? "el pantallazo" : null}
                {sourceKind === "video" ? "el video" : null}
                {!sourceKind ? "el material aportado" : null}. Corrija lo que haga
                falta antes de publicar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-background"
                onClick={runExtract}
                disabled={extract.isPending}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Rehacer borrador
              </Button>
            </div>
          </header>

          <div className="grid gap-5 px-5 py-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <div>
                <Label htmlFor="cn-title">Titular</Label>
                <Input
                  id="cn-title"
                  value={draft.title}
                  onChange={event => patch({ title: event.target.value })}
                  className="mt-2 font-serif text-lg"
                />
              </div>
              <div>
                <Label htmlFor="cn-desc">Bajada</Label>
                <Textarea
                  id="cn-desc"
                  value={draft.description}
                  onChange={event => patch({ description: event.target.value })}
                  rows={3}
                  className="mt-2"
                />
              </div>
              <div>
                <Label htmlFor="cn-body">Cuerpo</Label>
                <Textarea
                  id="cn-body"
                  value={draft.body}
                  onChange={event => patch({ body: event.target.value })}
                  rows={18}
                  className="mt-2 font-mono text-sm"
                />
              </div>
            </div>

            <aside className="space-y-4">
              <div>
                <Label>Sección</Label>
                <Select
                  value={draft.section}
                  onValueChange={value =>
                    patch({ section: value as SectionKey })
                  }
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SECTION_LIST.map(section => (
                      <SelectItem key={section.slug} value={section.slug}>
                        {section.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Calificación interna (no se publica)</Label>
                <div className="mt-2">
                  <RatingPicker
                    value={draft.rating}
                    onChange={rating => patch({ rating })}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="cn-source">Fuente (dominio)</Label>
                <Input
                  id="cn-source"
                  value={draft.sourceName}
                  onChange={event => patch({ sourceName: event.target.value })}
                  placeholder="crhoy.com"
                  className="mt-2"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Se muestra como atribución en gris al final de la nota, sin
                  enlace.
                </p>
              </div>
              <div>
                <Label htmlFor="cn-tags">Etiquetas</Label>
                <Input
                  id="cn-tags"
                  value={draft.tags}
                  onChange={event => patch({ tags: event.target.value })}
                  className="mt-2"
                />
              </div>
              <div className="border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">Portada que se usará</p>
                <p className="mt-1">
                  {coverImage && coverImage.aceptada
                    ? "Su imagen verificada."
                    : coverBlocked
                      ? "Ninguna: la imagen cargada fue rechazada por parecer un pantallazo."
                      : useSceneCover
                        ? "Imagen generada que recrea la escena del pantallazo, sin interfaz ni rostros."
                        : "Foto de licencia libre o ilustración de contexto sin rostros."}
                </p>
              </div>
            </aside>
          </div>

          {factsUsed ? (
            <details className="border-t border-border px-5 py-4">
              <summary className="cursor-pointer text-sm font-medium">
                Ver los hechos extraídos de la fuente (auditoría)
              </summary>
              <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                {factsUsed}
              </p>
            </details>
          ) : null}

          <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-border bg-muted/40 px-5 py-4">
            {coverBlocked ? (
              <span className="mr-auto flex items-center gap-2 text-sm text-destructive">
                <ShieldAlert className="h-4 w-4" />
                Quite la imagen rechazada para continuar
              </span>
            ) : (
              <span className="mr-auto flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4" />
                El material de la fuente no se publicará
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              className="bg-background"
              disabled={publish.isPending}
              onClick={() => submit(false)}
            >
              Guardar para revisión
            </Button>
            <Button
              type="button"
              disabled={publish.isPending || coverBlocked}
              onClick={() => submit(true)}
            >
              {publish.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Publicar ahora
            </Button>
          </footer>
        </section>
      ) : null}
    </AdminShell>
  );
}
