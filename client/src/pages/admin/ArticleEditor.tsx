import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import {
  ArrowLeft,
  Copy,
  ImagePlus,
  Link2,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  SECTIONS,
  SECTION_LIST,
  type ArticleStatus,
  type SectionKey,
} from "@shared/sections";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  EditorialAssigneeSelect,
  type EditorialAssignee,
} from "@/components/admin/EditorialAssigneeSelect";
import { RatingPicker } from "@/components/admin/RatingPicker";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { slugify } from "@shared/sections";
import { copyableSocialPostText } from "@shared/socialCopy";
import { normalizeSocialEmbedUrl } from "@shared/socialEmbed";
import { MCP_MODEL_OPTIONS, type MCPCost } from "@shared/mcpModels";

type FormState = {
  title: string;
  description: string;
  body: string;
  section: SectionKey;
  rating: number;
  status: ArticleStatus;
  assignedToEmail: string | null;
  imageUrl: string;
  videoUrl: string;
  relatedSocialUrl: string;
  socialCopy: string;
  author: string;
  tags: string;
  sourceName: string;
};

const EMPTY: FormState = {
  title: "",
  description: "",
  body: "",
  section: "nacionales",
  rating: 3,
  status: "pending",
  assignedToEmail: null,
  imageUrl: "",
  videoUrl: "",
  relatedSocialUrl: "",
  socialCopy: "",
  author: "Redacción PatriaCR",
  tags: "",
  sourceName: "",
};

const COPY_BODY_PROMPT =
  "Crea nota original que tenga titulo, descripcion o entradilla y cuerpo de la nota en modo humano para el diario patria CR, utiliza ## para los subtitulos y no agregues referencias ni links de las noticias originales, actua como editor de noticias";

/**
 * Recognises the shapes of a YouTube link people actually paste, so the preview
 * can show the embedded player before the note is saved. The server normalises
 * and validates the value again on save; this is only for the preview.
 */
const youTubeId = (value: string): string | null => {
  const raw = value.trim();
  if (!raw) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const match =
    /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/.exec(
      raw
    );
  return match ? match[1] : null;
};

export default function ArticleEditor() {
  const params = useParams<{ id?: string }>();
  const id = params?.id;
  const articleId = id ? Number(id) : undefined;
  const isEdit = Boolean(articleId && Number.isFinite(articleId));
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [loadedId, setLoadedId] = useState<number | null>(null);
  const [verificationNote, setVerificationNote] = useState<string | null>(null);
  const [mcpImagePrompt, setMcpImagePrompt] = useState("");
  const [mcpCost, setMcpCost] = useState<MCPCost>("medio");
  const [mcpModel, setMcpModel] = useState("claude-sonnet-5-5");
  const mcpModelOptions = MCP_MODEL_OPTIONS.filter(item => item.cost === mcpCost);
  const selectedMcp =
    MCP_MODEL_OPTIONS.find(item => item.model === mcpModel) ??
    mcpModelOptions[0] ??
    MCP_MODEL_OPTIONS[0];
  // Held so the hidden file input can be opened from a styled button.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const existing = trpc.admin.article.useQuery(
    { id: articleId as number },
    { enabled: isEdit }
  );
  const { data: assigneeData = [] } = trpc.admin.editorialAssignees.useQuery();
  const assignees = assigneeData as EditorialAssignee[];

  useEffect(() => {
    const row = existing.data;
    if (!row || loadedId === row.id) return;
    setForm({
      title: row.title,
      description: row.description,
      body: row.body,
      section: row.section as SectionKey,
      rating: row.rating,
      status: row.status as ArticleStatus,
      assignedToEmail: row.assignedToEmail ?? null,
      imageUrl: row.imageUrl ?? "",
      videoUrl: row.videoUrl ?? "",
      relatedSocialUrl: row.relatedSocialUrl ?? "",
      socialCopy: row.socialCopy ?? "",
      author: row.author ?? "Redacción PatriaCR",
      tags: row.tags ?? "",
      sourceName: row.sourceName ?? "",
    });
    setLoadedId(row.id);
  }, [existing.data, loadedId]);

  const update = (patch: Partial<FormState>) =>
    setForm(prev => ({ ...prev, ...patch }));

  useEffect(() => {
    if (!mcpModelOptions.some(item => item.model === mcpModel)) {
      setMcpModel(mcpModelOptions[0]?.model ?? "gpt-5.4-mini");
    }
  }, [mcpCost, mcpModel]);

  const copySocialPost = async () => {
    const text = copyableSocialPostText(form.socialCopy);
    if (!text) {
      toast.error("Primero escriba o genere el post para redes sociales");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Post copiado al portapapeles");
    } catch {
      toast.error(
        "No se pudo copiar el post. Selecciónelo y cópielo manualmente."
      );
    }
  };

  const copyPromptAndBody = async () => {
    const body = form.body.trim();
    if (!body) {
      toast.error("Primero escriba el cuerpo de la nota");
      return;
    }
    try {
      await navigator.clipboard.writeText(`${COPY_BODY_PROMPT}\n\n${body}`);
      toast.success("Prompt y cuerpo de la nota copiados al portapapeles");
    } catch {
      toast.error(
        "No se pudo copiar el contenido. Selecciónelo y cópielo manualmente."
      );
    }
  };

  const invalidate = () => {
    utils.admin.articles.invalidate();
    utils.admin.stats.invalidate();
    if (isEdit) utils.admin.article.invalidate({ id: articleId as number });
  };

  const createArticle = trpc.admin.createArticle.useMutation({
    onSuccess: () => {
      toast.success("Nota creada");
      invalidate();
      navigate("/dashboard/noticias");
    },
    onError: error => toast.error(error.message || "No se pudo crear la nota"),
  });

  const updateArticle = trpc.admin.updateArticle.useMutation({
    onSuccess: () => {
      toast.success("Cambios guardados");
      invalidate();
    },
    onError: error => toast.error(error.message || "No se pudo guardar"),
  });

  const saveRelatedSocial = trpc.admin.updateArticle.useMutation({
    onSuccess: () => {
      toast.success("Publicación relacionada guardada");
      if (isEdit) utils.admin.article.invalidate({ id: articleId as number });
    },
    onError: error =>
      toast.error(
        error.message || "No se pudo guardar la publicación relacionada"
      ),
  });

  const removeArticle = trpc.admin.deleteArticle.useMutation({
    onSuccess: () => {
      toast.success("Nota eliminada");
      invalidate();
      navigate("/dashboard/noticias");
    },
  });

  const improveWriting = trpc.admin.mcpImproveArticle.useMutation({
    onSuccess: result => {
      update({
        title: result.title,
        description: result.description,
        body: result.body,
      });
      setVerificationNote(result.verificationNote ?? null);
      toast.success("Nota mejorada con MCP. Revise los cambios antes de guardar.");
    },
    onError: error => toast.error(error.message || "No se pudo mejorar la nota con MCP"),
  });

  const mcpGenerateSocialPost = trpc.admin.mcpGenerateSocialPost.useMutation({
    onSuccess: result => {
      update({ socialCopy: result.socialPost });
      toast.success("Post generado con MCP");
    },
    onError: error => toast.error(error.message || "No se pudo generar el post con MCP"),
  });

  const mcpGenerateImage = trpc.admin.mcpGenerateArticleImage.useMutation({
    onSuccess: result => {
      update({ imageUrl: result.url });
      toast.success("Imagen propuesta con MCP. Revísela y guarde la nota.");
    },
    onError: error => toast.error(error.message || "No se pudo generar la imagen con MCP"),
  });

  const uploadImage = trpc.admin.uploadArticleImage.useMutation({
    onSuccess: result => {
      update({ imageUrl: result.url });
      toast.success("Imagen subida");
    },
    // The server explains each refusal (format, size, not an image), so show it
    // rather than a generic failure the editor cannot act on.
    onError: error =>
      toast.error(error.message || "No se pudo subir la imagen"),
  });

  const uploadVideo = trpc.admin.uploadArticleVideo.useMutation({
    onSuccess: result => {
      update({ videoUrl: result.url });
      toast.success("Video subido");
    },
    onError: error => toast.error(error.message || "No se pudo subir el video"),
  });

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => toast.error("No se pudo leer el archivo");
    reader.onload = () => {
      const value = typeof reader.result === "string" ? reader.result : "";
      if (!value) {
        toast.error("No se pudo leer el archivo");
        return;
      }
      uploadImage.mutate({
        data: value,
        contentType: file.type,
        articleId: isEdit ? (articleId as number) : undefined,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleVideoPicked = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => toast.error("No se pudo leer el archivo");
    reader.onload = () => {
      const value = typeof reader.result === "string" ? reader.result : "";
      if (!value) {
        toast.error("No se pudo leer el archivo");
        return;
      }
      uploadVideo.mutate({
        data: value,
        contentType: file.type,
        articleId: isEdit ? (articleId as number) : undefined,
      });
    };
    reader.readAsDataURL(file);
  };

  const saving = createArticle.isPending || updateArticle.isPending;
  const relatedSocial = normalizeSocialEmbedUrl(form.relatedSocialUrl);
  const relatedSocialReady = relatedSocial.ok && Boolean(relatedSocial.url);

  const handleSubmit = () => {
    if (form.title.trim().length < 6) {
      toast.error("El título debe tener al menos 6 caracteres");
      return;
    }
    if (form.description.trim().length < 10) {
      toast.error("La descripción debe tener al menos 10 caracteres");
      return;
    }
    if (form.body.trim().length < 40) {
      toast.error("El cuerpo debe tener al menos 40 caracteres");
      return;
    }
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      body: form.body.trim(),
      section: form.section,
      rating: form.rating,
      status: form.status,
      assignedToEmail: form.assignedToEmail,
      imageUrl: form.imageUrl.trim(),
      videoUrl: form.videoUrl.trim(),
      relatedSocialUrl: form.relatedSocialUrl.trim(),
      socialCopy: form.socialCopy.trim(),
      author: form.author.trim() || "Redacción PatriaCR",
      tags: form.tags.trim(),
      sourceName: form.sourceName.trim(),
    };
    if (isEdit) {
      updateArticle.mutate({ id: articleId as number, ...payload });
    } else {
      createArticle.mutate(payload);
    }
  };

  const previewSlug = slugify(form.title) || "título-de-la-nota";
  const previewYouTube = youTubeId(form.videoUrl);

  return (
    <AdminShell
      title={isEdit ? "Editar nota" : "Nueva nota"}
      description={
        isEdit
          ? "Ajuste el contenido, la imagen, la sección y la calificación interna."
          : "Redacte una nota manualmente. El enlace se genera automáticamente desde el título."
      }
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/dashboard/noticias")}
          >
            <ArrowLeft />
            Volver
          </Button>
          {isEdit && (
            <Button
              variant="outline"
              size="sm"
              disabled={removeArticle.isPending}
              onClick={() => removeArticle.mutate({ id: articleId as number })}
            >
              <Trash2 />
              Eliminar
            </Button>
          )}
          <Button size="sm" disabled={saving} onClick={handleSubmit}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            Guardar
          </Button>
        </>
      }
    >
      {isEdit && existing.isLoading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[1fr_320px] lg:items-start">
          {/*
            The body of a real note runs to several thousand pixels, so on
            desktop the side column used to end within the first screen and
            everything below it was body text: scrolling to look for the video
            panel scrolled right past it. The side column now travels with the
            scroll, and on mobile it is ordered before the body so the media
            panels are not buried under the full text.
          */}
          <div className="space-y-5 clc-panel p-5 order-2 lg:order-1">
            <div className="space-y-1.5">
              <Label htmlFor="title">Título</Label>
              <Input
                id="title"
                value={form.title}
                placeholder="Título de la nota"
                onChange={event => update({ title: event.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Enlace público: /noticia/{previewSlug}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="description">Descripción / entradilla</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!form.body.trim()}
                  onClick={copyPromptAndBody}
                >
                  <Copy />
                  Copiar prompt y cuerpo
                </Button>
              </div>
              <Textarea
                id="description"
                rows={3}
                value={form.description}
                placeholder="Resumen breve que aparece en la portada y en los listados"
                onChange={event => update({ description: event.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="body">Cuerpo de la nota</Label>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!form.body.trim()}
                    >
                      <Trash2 />
                      Borrar cuerpo
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        ¿Borrar el cuerpo de la nota?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        Se eliminará todo el texto del cuerpo que todavía no se
                        haya guardado. Esta acción no se puede deshacer.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        onClick={() => {
                          update({ body: "" });
                          toast.success(
                            "Cuerpo borrado. Recuerde guardar la nota."
                          );
                        }}
                      >
                        Borrar cuerpo
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
              <Textarea
                id="body"
                rows={16}
                value={form.body}
                placeholder="Escriba el cuerpo completo. Separe los parrafos con una linea en blanco."
                onChange={event => update({ body: event.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Para un subtítulo, escríbalo entre asteriscos en una línea
                aparte:{" "}
                <code className="rounded bg-muted px-1 py-0.5">
                  *Qué dice el informe*
                </code>
                . Dentro de un párrafo, use{" "}
                <code className="rounded bg-muted px-1 py-0.5">**texto**</code>{" "}
                para negrita. Los subtítulos generados por OpenAI se escriben
                como{" "}
                <code className="rounded bg-muted px-1 py-0.5">
                  ## Subtítulo
                </code>
                .
              </p>
            </div>
          </div>

          {/*
            Sticky, but deliberately WITHOUT an inner scroll: capping the height
            and scrolling inside made the video panel reachable only by scrolling
            with the cursor over this narrow column, which is exactly the kind of
            hidden affordance that caused the report. The column travels with the
            page instead, so the panels stay in the document's own scroll.
          */}
          <div className="order-1 space-y-5 lg:order-2 lg:sticky lg:top-6 lg:self-start">
            <section className="rounded-lg border border-primary/25 bg-primary/[0.04] p-4">
              <div className="flex flex-col gap-3">
                <div>
                  <p className="text-sm font-semibold">
                    Asistencia editorial por MCP
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Escoja un nivel de costo y un modelo. Las respuestas se
                    reflejan en título, descripción, cuerpo o post, pero nada
                    se guarda hasta presionar Guardar.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <div className="space-y-1.5">
                    <Label>Nivel de costo</Label>
                    <Select
                      value={mcpCost}
                      onValueChange={value => setMcpCost(value as MCPCost)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="bajo">Bajo</SelectItem>
                        <SelectItem value="medio">Medio</SelectItem>
                        <SelectItem value="alto">Alto</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Modelo disponible</Label>
                    <Select value={mcpModel} onValueChange={setMcpModel}>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccione un modelo" />
                      </SelectTrigger>
                      <SelectContent>
                        {mcpModelOptions.map(item => (
                          <SelectItem key={item.model} value={item.model}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="mcpImagePrompt">
                      Instrucciones adicionales para la imagen (opcional)
                    </Label>
                    <Textarea
                      id="mcpImagePrompt"
                      value={mcpImagePrompt}
                      onChange={event => setMcpImagePrompt(event.target.value)}
                      placeholder="Ej.: mostrar un laboratorio de ciberseguridad sin personas ni texto"
                      maxLength={2000}
                      rows={3}
                    />
                    <p className="text-xs text-muted-foreground">
                      Se combinarán con el título y la descripción. No sustituye las reglas de relevancia, seguridad y ausencia de texto incrustado.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="default"
                    className="w-full"
                    disabled={
                      improveWriting.isPending ||
                      form.title.trim().length < 6 ||
                      form.description.trim().length < 10 ||
                      form.body.trim().length < 120
                    }
                    onClick={() =>
                      improveWriting.mutate({
                        articleId: isEdit ? (articleId as number) : undefined,
                        provider: selectedMcp.provider,
                        model: selectedMcp.model,
                        title: form.title.trim(),
                        description: form.description.trim(),
                        body: form.body.trim(),
                      })
                    }
                  >
                    {improveWriting.isPending ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Sparkles />
                    )}
                    Mejorar nota
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={
                      mcpGenerateSocialPost.isPending ||
                      form.title.trim().length < 6 ||
                      form.description.trim().length < 10 ||
                      form.body.trim().length < 120
                    }
                    onClick={() =>
                      mcpGenerateSocialPost.mutate({
                        provider: selectedMcp.provider,
                        model: selectedMcp.model,
                        title: form.title.trim(),
                        description: form.description.trim(),
                        body: form.body.trim(),
                      })
                    }
                  >
                    {mcpGenerateSocialPost.isPending ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Sparkles />
                    )}
                    Generar post
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={
                      mcpGenerateImage.isPending ||
                      selectedMcp.provider !== "openai" ||
                      form.title.trim().length < 6 ||
                      form.description.trim().length < 10
                    }
                    onClick={() =>
                      mcpGenerateImage.mutate({
                        articleId: isEdit ? (articleId as number) : undefined,
                        provider: selectedMcp.provider,
                        model: selectedMcp.model,
                        title: form.title.trim(),
                        description: form.description.trim(),
                        prompt: mcpImagePrompt.trim() || undefined,
                      })
                    }
                  >
                    {mcpGenerateImage.isPending ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <ImagePlus />
                    )}
                    {selectedMcp.provider === "openai"
                      ? "Solicitar imagen"
                      : "Imagen: seleccione OpenAI"}
                  </Button>
                </div>
              </div>
              {verificationNote && (
                <p className="mt-3 rounded-md border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-foreground">
                  <strong>Resultado del cotejo:</strong> {verificationNote}
                </p>
              )}
            </section>

            <section className="space-y-4 clc-panel p-5">
              <div className="space-y-1.5">
                <Label>Sección</Label>
                <Select
                  value={form.section}
                  onValueChange={value =>
                    update({ section: value as SectionKey })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SECTION_LIST.map(item => (
                      <SelectItem key={item.slug} value={item.slug}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {SECTIONS[form.section]?.scope === "costa-rica"
                    ? "Enfoque Costa Rica"
                    : "Enfoque internacional"}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label>Estado</Label>
                <Select
                  value={form.status}
                  onValueChange={value =>
                    update({ status: value as ArticleStatus })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">
                      Pendiente de aprobar
                    </SelectItem>
                    <SelectItem value="semiaprobada">
                      Semiaprobada para trabajar
                    </SelectItem>
                    <SelectItem value="trabajada">Trabajada</SelectItem>
                    <SelectItem value="published">Publicada</SelectItem>
                    <SelectItem value="rejected">Descartada</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Responsable editorial</Label>
                <EditorialAssigneeSelect
                  assignees={assignees}
                  value={form.assignedToEmail}
                  disabled={saving}
                  onChange={assignedToEmail => update({ assignedToEmail })}
                />
                <p className="text-xs text-muted-foreground">
                  Asigne esta nota a una persona del equipo. Esto no modifica
                  sus permisos de acceso.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label>Calificación interna</Label>
                <RatingPicker
                  value={form.rating}
                  onChange={rating => update({ rating })}
                />
                <p className="text-xs text-muted-foreground">
                  Solo visible aquí. Define la jerarquia en la portada: 5 va al
                  espacio principal.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="author">Autor</Label>
                <Input
                  id="author"
                  value={form.author}
                  onChange={event => update({ author: event.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tags">Etiquetas (separadas por coma)</Label>
                <Input
                  id="tags"
                  value={form.tags}
                  placeholder="asamblea, presupuesto"
                  onChange={event => update({ tags: event.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="socialCopy">Post para redes sociales</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!copyableSocialPostText(form.socialCopy)}
                    onClick={copySocialPost}
                  >
                    <Copy />
                    Copiar post
                  </Button>
                </div>
                <Textarea
                  id="socialCopy"
                  rows={8}
                  value={form.socialCopy}
                  placeholder={`Resumen breve de la nota\n\nVer la nota en el siguiente link:\n\n#CostaRica #Noticias #PatriaCR`}
                  onChange={event => update({ socialCopy: event.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Revise y ajuste este texto antes de usarlo. El enlace se
                  agrega después de la frase “Ver la nota en el siguiente
                  link:”; esta nota sigue pendiente hasta que usted la apruebe.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sourceName">Fuente (dominio)</Label>
                <Input
                  id="sourceName"
                  value={form.sourceName}
                  placeholder="nacion.com"
                  onChange={event => update({ sourceName: event.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Se muestra como crédito discreto al final de la nota. Nunca se
                  publica como enlace.
                </p>
              </div>
            </section>

            <section className="space-y-3 clc-panel p-5">
              <Label htmlFor="imageUrl">Imagen destacada</Label>
              <div className="aspect-[16/10] w-full overflow-hidden bg-muted">
                {form.imageUrl ? (
                  <img
                    src={form.imageUrl}
                    alt="Vista previa"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
                    <ImagePlus className="h-5 w-5" />
                    Sin imagen
                  </div>
                )}
              </div>
              <Input
                id="imageUrl"
                value={form.imageUrl}
                placeholder="https://..."
                onChange={event => update({ imageUrl: event.target.value })}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={event => {
                  handleFilePicked(event.target.files?.[0]);
                  // Cleared so picking the same file twice fires onChange again.
                  event.target.value = "";
                }}
              />
              <Button
                variant="outline"
                className="w-full"
                disabled={uploadImage.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadImage.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Upload />
                )}
                Subir una imagen
              </Button>
              <p className="text-xs text-muted-foreground">
                Puede subir una imagen propia (JPG, PNG, WEBP o GIF, hasta 8 MB)
                o pegar una URL. Para solicitarla a OpenAI, use el botón del
                panel MCP; la propuesta no se publica hasta que la revise y
                presione Guardar.
              </p>
            </section>

            {/*
              Video is optional and independent of the cover image: a note can
              have both. Two routes are offered because they solve different
              cases — an own recording that must live on our domain, and material
              already published on YouTube, where the link is preferable to
              re-uploading it.
            */}
            <section className="space-y-3 clc-panel p-5">
              <Label htmlFor="videoUrl">Video (opcional)</Label>
              <div className="aspect-video w-full overflow-hidden bg-muted">
                {previewYouTube ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${previewYouTube}`}
                    title="Vista previa del video"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full"
                  />
                ) : form.videoUrl.trim() ? (
                  <video
                    src={form.videoUrl.trim()}
                    controls
                    preload="metadata"
                    className="h-full w-full bg-black"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
                    <Video className="h-5 w-5" />
                    Sin video
                  </div>
                )}
              </div>
              <Input
                id="videoUrl"
                value={form.videoUrl}
                placeholder="https://www.youtube.com/watch?v=..."
                onChange={event => update({ videoUrl: event.target.value })}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm"
                className="hidden"
                onChange={event => {
                  handleVideoPicked(event.target.files?.[0]);
                  // Cleared so picking the same file twice fires onChange again.
                  event.target.value = "";
                }}
              />
              <Button
                variant="outline"
                className="w-full"
                disabled={uploadVideo.isPending}
                onClick={() => videoInputRef.current?.click()}
              >
                {uploadVideo.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Upload />
                )}
                Subir un video
              </Button>
              {form.videoUrl.trim() ? (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => update({ videoUrl: "" })}
                >
                  <X />
                  Quitar el video
                </Button>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Dos opciones: pegue el enlace de YouTube y se muestra el
                reproductor incrustado en la nota, o suba un archivo propio en
                MP4 (H.264) o WEBM, hasta 64 MB. No se admite .mov de iPhone
                porque no todos los navegadores lo reproducen ni Google lo
                indexa; conviértalo a MP4. Para material largo conviene YouTube.
              </p>
            </section>

            <section className="space-y-2.5 clc-panel p-5">
              <Label
                htmlFor="relatedSocialUrl"
                className="flex items-center gap-2"
              >
                <Link2 className="h-4 w-4" />
                Publicación relacionada (opcional)
              </Label>
              <Input
                id="relatedSocialUrl"
                value={form.relatedSocialUrl}
                placeholder="https://www.facebook.com/... o https://www.instagram.com/p/..."
                onChange={event =>
                  update({ relatedSocialUrl: event.target.value })
                }
              />
              {form.relatedSocialUrl.trim() && !relatedSocial.ok ? (
                <p className="text-xs text-destructive">
                  {relatedSocial.message}
                </p>
              ) : relatedSocialReady ? (
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Enlace de{" "}
                  {relatedSocial.provider === "facebook"
                    ? "Facebook"
                    : "Instagram"}{" "}
                  listo para guardar e integrar.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Pegue un enlace público de Facebook o un post o reel público
                  de Instagram. Se mostrará dentro de la nota como publicación
                  integrada, separada del video.
                </p>
              )}
              {isEdit ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full"
                  disabled={!relatedSocialReady || saveRelatedSocial.isPending}
                  onClick={() =>
                    saveRelatedSocial.mutate({
                      id: articleId as number,
                      relatedSocialUrl: form.relatedSocialUrl.trim(),
                    })
                  }
                >
                  {saveRelatedSocial.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Save />
                  )}
                  Guardar publicación relacionada
                </Button>
              ) : null}
            </section>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
