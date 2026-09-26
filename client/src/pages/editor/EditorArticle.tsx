import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, Copy, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";

type FormState = {
  title: string;
  description: string;
  body: string;
};

const EMPTY: FormState = { title: "", description: "", body: "" };

export default function EditorArticle() {
  const { id } = useParams<{ id: string }>();
  const articleId = Number(id);
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [loadedId, setLoadedId] = useState<number | null>(null);
  const article = trpc.editor.article.useQuery(
    { id: articleId },
    { enabled: Number.isFinite(articleId) && articleId > 0 }
  );

  useEffect(() => {
    if (!article.data || article.data.id === loadedId) return;
    setForm({
      title: article.data.title,
      description: article.data.description,
      body: article.data.body,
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

  const update = (patch: Partial<FormState>) =>
    setForm(current => ({ ...current, ...patch }));

  const copyDescription = async () => {
    const text = form.description.trim();
    if (!text) {
      toast.error("Primero escriba una descripción");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Descripción copiada al portapapeles");
    } catch {
      toast.error(
        "No se pudo copiar la descripción. Selecciónela y cópiela manualmente."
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
    save.mutate({
      id: articleId,
      title: form.title.trim(),
      description: form.description.trim(),
      body: form.body.trim(),
    });
  };

  return (
    <AdminShell
      title="Trabajar nota"
      description="Puede corregir el título, la entradilla y el contenido de la nota que se le asignó. Al guardar se marca como trabajada."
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
            disabled={save.isPending || article.isLoading}
            onClick={submit}
          >
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            Guardar trabajo
          </Button>
        </>
      }
    >
      {article.isLoading ? (
        <div className="flex min-h-[35vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : article.isError ? (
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
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="description">Descripción / entradilla</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!form.description.trim()}
                onClick={copyDescription}
              >
                <Copy />
                Copiar descripción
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
            <Label htmlFor="body">Cuerpo de la nota</Label>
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
