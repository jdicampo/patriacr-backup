import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, Copy, Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { SECTION_LIST, type SectionKey } from "@shared/sections";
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

type FormState = {
  title: string;
  description: string;
  body: string;
  section: SectionKey;
};

const EMPTY: FormState = {
  title: "",
  description: "",
  body: "",
  section: "nacionales",
};

const COPY_PROMPT =
  "Crea nota original que tenga titulo, descripcion o entradilla y cuerpo de la nota en modo humano para el diario patria CR, utiliza ## para los subtitulos y no agregues referencias ni links de las noticias originales, actua como editor de noticias";

export default function EditorArticle() {
  const { id } = useParams<{ id: string }>();
  const isCreate = id === "nueva";
  const articleId = Number(id);
  const isEdit = !isCreate && Number.isFinite(articleId) && articleId > 0;
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [loadedId, setLoadedId] = useState<number | null>(null);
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
    });
    setLoadedId(article.data.id);
  }, [article.data, loadedId]);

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

  const update = (patch: Partial<FormState>) =>
    setForm(current => ({ ...current, ...patch }));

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
    };
    if (isCreate) {
      create.mutate(payload);
    } else {
      save.mutate({
        id: articleId,
        title: payload.title,
        description: payload.description,
        body: payload.body,
      });
    }
  };

  const saving = save.isPending || create.isPending;

  return (
    <AdminShell
      title={isCreate ? "Nueva nota" : "Trabajar nota"}
      description={
        isCreate
          ? "Redacte una nota propia. Al guardarla queda en estado Trabajada y espera la revisión de un administrador."
          : "Puede corregir el título, la entradilla y el contenido de la nota que se le asignó. Al guardar se marca como trabajada."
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
        <div className="mx-auto max-w-4xl space-y-5 clc-panel p-5">
          <div className="space-y-1.5">
            <Label htmlFor="title">Título</Label>
            <Input
              id="title"
              value={form.title}
              onChange={event => update({ title: event.target.value })}
            />
          </div>
          {isCreate && (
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
          )}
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
              onChange={event => update({ body: event.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Use **texto** para negrita dentro de un párrafo y ## Subtítulo
              para un encabezado interno.
            </p>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
