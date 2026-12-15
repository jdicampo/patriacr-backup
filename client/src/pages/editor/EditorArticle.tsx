import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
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
import { SECTION_LIST, type SectionKey } from "@shared/sections";
import { copyableSocialPostText } from "@shared/socialCopy";
import { normalizeSocialEmbedUrl } from "@shared/socialEmbed";
import { AdminShell } from "@/components/admin/AdminShell";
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
import { MCP_MODEL_OPTIONS, type MCPCost } from "@shared/mcpModels";

type FormState = {
  title: string;
  description: string;
  body: string;
  section: SectionKey;
  imageUrl: string;
  videoUrl: string;
  relatedSocialUrl: string;
  author: string;
  tags: string;
  socialCopy: string;
  sourceName: string;
  sourceUrl: string;
};

const EMPTY: FormState = {
  title: "",
  description: "",
  body: "",
  section: "nacionales",
  imageUrl: "",
  videoUrl: "",
  relatedSocialUrl: "",
  author: "Redacción PatriaCR",
  tags: "",
  socialCopy: "",
  sourceName: "",
  sourceUrl: "",
};

const COPY_PROMPT =
  "Crea nota original que tenga titulo, descripcion o entradilla y cuerpo de la nota en modo humano para el diario patria CR, utiliza ## para los subtitulos y no agregues referencias ni links de las noticias originales, actua como editor de noticias";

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

export default function EditorArticle() {
  const { id } = useParams<{ id: string }>();
  const isCreate = id === "nueva";
  const articleId = Number(id);
  const isEdit = !isCreate && Number.isFinite(articleId) && articleId > 0;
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
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const article = trpc.editor.article.useQuery(
    { id: articleId },
    { enabled: isEdit }
  );

  useEffect(() => {
    if (!article.data || article.data.id === loadedId) return;
    setForm({
      title: article.data.title,
      description: article.data.description,
      body: article.data.body,
      section: article.data.section as SectionKey,
      imageUrl: article.data.imageUrl ?? "",
      videoUrl: article.data.videoUrl ?? "",
      relatedSocialUrl: article.data.relatedSocialUrl ?? "",
      author: article.data.author ?? "Redacción PatriaCR",
      tags: article.data.tags ?? "",
      socialCopy: article.data.socialCopy ?? "",
      sourceName: article.data.sourceName ?? "",
      sourceUrl: article.data.sourceUrl ?? "",
    });
    setLoadedId(article.data.id);
  }, [article.data, loadedId]);

  useEffect(() => {
    if (!mcpModelOptions.some(item => item.model === mcpModel)) {
      setMcpModel(mcpModelOptions[0]?.model ?? "gpt-5.4-mini");
    }
  }, [mcpCost, mcpModel]);

  const save = trpc.editor.saveArticle.useMutation({
    onSuccess: () => {
      utils.editor.assignedArticles.invalidate();
      utils.editor.article.invalidate({ id: articleId });
      toast.success("Nota guardada y marcada como trabajada");
      navigate("/dashboard");
    },
    onError: error =>
      toast.error(error.message || "No se pudo guardar la nota"),
  });

  const create = trpc.editor.createArticle.useMutation({
    onSuccess: () => {
      utils.editor.assignedArticles.invalidate();
      toast.success("Nota creada y marcada como trabajada");
      navigate("/dashboard");
    },
    onError: error => toast.error(error.message || "No se pudo crear la nota"),
  });

  const uploadImage = trpc.editor.uploadArticleImage.useMutation({
    onSuccess: result => {
      update({ imageUrl: result.url });
      toast.success("Imagen subida. Guarde la nota para conservarla.");
    },
    onError: error =>
      toast.error(error.message || "No se pudo subir la imagen"),
  });

  const uploadVideo = trpc.editor.uploadArticleVideo.useMutation({
    onSuccess: result => {
      update({ videoUrl: result.url });
      toast.success("Video subido. Guarde la nota para conservarlo.");
    },
    onError: error => toast.error(error.message || "No se pudo subir el video"),
  });

  const improveWriting = trpc.editor.mcpImproveArticle.useMutation({
    onSuccess: result => {
      update({ title: result.title, description: result.description, body: result.body });
      setVerificationNote(result.verificationNote ?? null);
      toast.success("Nota mejorada con MCP. Revise los cambios antes de guardar.");
    },
    onError: error => toast.error(error.message || "No se pudo mejorar la nota con MCP"),
  });

  const generateSocialPost = trpc.editor.mcpGenerateSocialPost.useMutation({
    onSuccess: result => {
      update({ socialCopy: result.socialPost });
      toast.success("Post generado con MCP. Revíselo antes de guardar.");
    },
    onError: error => toast.error(error.message || "No se pudo generar el post con MCP"),
  });

  const mcpGenerateImage = trpc.editor.mcpGenerateArticleImage.useMutation({
    onSuccess: result => {
      update({ imageUrl: result.url });
      toast.success("Imagen propuesta con MCP. Revísela y guarde la nota.");
    },
    onError: error => toast.error(error.message || "No se pudo generar la imagen con MCP"),
  });

  const update = (patch: Partial<FormState>) =>
    setForm(current => ({ ...current, ...patch }));

  const handleImagePicked = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => toast.error("No se pudo leer el archivo");
    reader.onload = () => {
      const data = typeof reader.result === "string" ? reader.result : "";
      if (!data) return toast.error("No se pudo leer el archivo");
      uploadImage.mutate({
        data,
        contentType: file.type,
        articleId: isEdit ? articleId : undefined,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleVideoPicked = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => toast.error("No se pudo leer el archivo");
    reader.onload = () => {
      const data = typeof reader.result === "string" ? reader.result : "";
      if (!data) return toast.error("No se pudo leer el archivo");
      uploadVideo.mutate({
        data,
        contentType: file.type,
        articleId: isEdit ? articleId : undefined,
      });
    };
    reader.readAsDataURL(file);
  };

  const copyPromptAndBody = async () => {
    const body = form.body.trim();
    if (!body) {
      toast.error("Primero escriba el cuerpo de la nota");
      return;
    }
    try {
      await navigator.clipboard.writeText(`${COPY_PROMPT}\n\n${body}`);
      toast.success("Prompt y cuerpo de la nota copiados al portapapeles");
    } catch {
      toast.error(
        "No se pudo copiar el contenido. Selecciónelo y cópielo manualmente."
      );
    }
  };

  const copySocialPost = async () => {
    const text = copyableSocialPostText(form.socialCopy);
    if (!text) {
      toast.error("Primero escriba el post para redes sociales");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Post copiado al portapapeles");
    } catch {
      toast.error("No se pudo copiar el post. Inténtelo nuevamente.");
    }
  };

  const submit = () => {
    if (
      form.title.trim().length < 6 ||
      form.description.trim().length < 10 ||
      form.body.trim().length < 40
    ) {
      toast.error(
        "Revise el título, la descripción y el cuerpo antes de guardar"
      );
      return;
    }
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      body: form.body.trim(),
      section: form.section,
      imageUrl: form.imageUrl.trim(),
      videoUrl: form.videoUrl.trim(),
      relatedSocialUrl: form.relatedSocialUrl.trim(),
      author: form.author.trim() || "Redacción PatriaCR",
      tags: form.tags.trim(),
      socialCopy: form.socialCopy.trim(),
      sourceName: form.sourceName.trim(),
      sourceUrl: form.sourceUrl.trim(),
    };
    if (isCreate) create.mutate(payload);
    else save.mutate({ id: articleId, ...payload });
  };

  const saving = save.isPending || create.isPending;
  const relatedSocial = normalizeSocialEmbedUrl(form.relatedSocialUrl);
  const previewYouTube = youTubeId(form.videoUrl);

  return (
    <AdminShell
      title={isCreate ? "Nueva nota" : "Trabajar nota"}
      description={
        isCreate
          ? "Complete la ficha editorial. Al guardar queda autoasignada a su correo y en estado Trabajada para revisión."
          : "Complete contenido, medios y datos editoriales de su nota. Al guardar se mantiene en estado Trabajada para revisión."
      }
      actions={
        <>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">
              <ArrowLeft />
              Volver
            </Link>
          </Button>
          <Button
            size="sm"
            disabled={saving || (!isCreate && article.isLoading)}
            onClick={submit}
          >
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            {isCreate ? "Guardar nota" : "Guardar trabajo"}
          </Button>
        </>
      }
    >
      {!isCreate && article.isLoading ? (
        <div className="flex min-h-[35vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : !isCreate && article.isError ? (
        <div className="clc-panel px-6 py-14 text-center">
          <h2 className="clc-title text-xl">Esta nota no está disponible</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Solo puede abrir notas que estén asignadas a su correo y pendientes
            de trabajo editorial.
          </p>
        </div>
      ) : (
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="order-2 space-y-5 clc-panel p-5 lg:order-1">
            <div className="space-y-1.5">
              <Label htmlFor="title">Título</Label>
              <Input
                id="title"
                value={form.title}
                placeholder="Título de la nota"
                onChange={event => update({ title: event.target.value })}
              />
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
                rows={4}
                value={form.description}
                placeholder="Resumen breve para portada y listados"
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
                rows={20}
                value={form.body}
                placeholder="Escriba el cuerpo completo. Use ## para subtítulos y **texto** para negritas."
                onChange={event => update({ body: event.target.value })}
              />
            </div>
          </div>

          <div className="order-1 space-y-5 lg:sticky lg:top-6 lg:order-2 lg:self-start">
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
                    {SECTION_LIST.map(section => (
                      <SelectItem key={section.slug} value={section.slug}>
                        {section.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                <Label htmlFor="sourceName">Fuente (dominio)</Label>
                <Input
                  id="sourceName"
                  value={form.sourceName}
                  placeholder="nacion.com"
                  onChange={event => update({ sourceName: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sourceUrl">Enlace de fuente (interno)</Label>
                <Input
                  id="sourceUrl"
                  type="url"
                  value={form.sourceUrl}
                  placeholder="https://..."
                  onChange={event => update({ sourceUrl: event.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Sirve para que el equipo compruebe la fuente. No se publica
                  como enlace.
                </p>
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
                  rows={6}
                  value={form.socialCopy}
                  placeholder="Resumen breve para Facebook e Instagram"
                  onChange={event => update({ socialCopy: event.target.value })}
                />
              </div>
            </section>

            {isEdit ? (
              <section className="space-y-3 clc-panel border-primary/30 p-5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <div>
                    <h2 className="font-semibold">Asistente MCP</h2>
                    <p className="text-xs text-muted-foreground">
                      Las propuestas quedan en el formulario y solo se guardan cuando usted lo decide.
                    </p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Proveedor y modelo</Label>
                    <Select value={mcpModel} onValueChange={setMcpModel}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {mcpModelOptions.map(option => (
                          <SelectItem key={option.model} value={option.model}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Nivel de costo</Label>
                    <Select value={mcpCost} onValueChange={value => setMcpCost(value as MCPCost)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="bajo">Bajo</SelectItem>
                        <SelectItem value="medio">Medio</SelectItem>
                        <SelectItem value="alto">Alto</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button
                  type="button"
                  className="w-full"
                  disabled={improveWriting.isPending || !form.body.trim()}
                  onClick={() => improveWriting.mutate({
                    articleId,
                    provider: selectedMcp.provider,
                    model: selectedMcp.model,
                    title: form.title,
                    description: form.description,
                    body: form.body,
                  })}
                >
                  {improveWriting.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
                  Mejorar nota completa
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={generateSocialPost.isPending || !form.body.trim()}
                  onClick={() => generateSocialPost.mutate({
                    articleId,
                    provider: selectedMcp.provider,
                    model: selectedMcp.model,
                    title: form.title,
                    description: form.description,
                    body: form.body,
                  })}
                >
                  {generateSocialPost.isPending ? <Loader2 className="animate-spin" /> : <Copy />}
                  Generar post para redes
                </Button>
                <div className="space-y-1.5">
                  <Label htmlFor="mcpImagePrompt">Instrucciones adicionales para la imagen (opcional)</Label>
                  <Textarea
                    id="mcpImagePrompt"
                    rows={3}
                    maxLength={2000}
                    value={mcpImagePrompt}
                    placeholder="Ej.: enfoque documental, sin texto y con elementos verificables de la nota"
                    onChange={event => setMcpImagePrompt(event.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={mcpGenerateImage.isPending || !form.title.trim()}
                  onClick={() => mcpGenerateImage.mutate({
                    articleId,
                    provider: "openai",
                    model: "gpt-image-1",
                    title: form.title,
                    description: form.description,
                    additionalPrompt: mcpImagePrompt,
                  })}
                >
                  {mcpGenerateImage.isPending ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                  Solicitar imagen a OpenAI
                </Button>
                {verificationNote ? (
                  <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
                    Verificación sugerida: {verificationNote}
                  </p>
                ) : null}
              </section>
            ) : null}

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
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={event => {
                  handleImagePicked(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={uploadImage.isPending}
                onClick={() => imageInputRef.current?.click()}
              >
                {uploadImage.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Upload />
                )}
                Subir una imagen
              </Button>
              {form.imageUrl ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => update({ imageUrl: "" })}
                >
                  <X /> Quitar imagen
                </Button>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Use una imagen relacionada y publicable. Se optimizará al
                guardar; la nota seguirá en revisión.
              </p>
            </section>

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
                ) : form.videoUrl ? (
                  <video
                    src={form.videoUrl}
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
                  event.target.value = "";
                }}
              />
              <Button
                type="button"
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
              {form.videoUrl ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => update({ videoUrl: "" })}
                >
                  <X /> Quitar video
                </Button>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Pegue un enlace de YouTube o suba un archivo MP4 o WEBM propio.
                La nota no se publica automáticamente.
              </p>
            </section>

            <section className="space-y-2.5 clc-panel p-5">
              <Label
                htmlFor="relatedSocialUrl"
                className="flex items-center gap-2"
              >
                <Link2 className="h-4 w-4" /> Publicación relacionada (opcional)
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
              ) : (
                <p className="text-xs text-muted-foreground">
                  Agregue un enlace público de Facebook o un post o reel público
                  de Instagram.
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
