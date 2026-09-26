import { useState } from "react";
import { Link } from "wouter";
import { SECTIONS, SECTION_LIST, type SectionKey } from "@shared/sections";
import {
  Check,
  CheckCheck,
  Gavel,
  ImagePlus,
  Loader2,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  EditorialAssigneeSelect,
  type EditorialAssignee,
} from "@/components/admin/EditorialAssigneeSelect";
import { RatingPicker } from "@/components/admin/RatingPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { trpc } from "@/lib/trpc";

export default function ReviewQueue() {
  const [section, setSection] = useState<"all" | SectionKey>("all");
  const [reviewStatus, setReviewStatus] = useState<"pending" | "semiaprobada">(
    "pending"
  );
  const utils = trpc.useUtils();

  // Same object the mutation addresses, so the optimistic write lands on the entry
  // this list renders.
  const listInput = {
    status: reviewStatus,
    section: section === "all" ? undefined : section,
    page: 1,
    pageSize: 60,
  } as const;

  const { data, isLoading } = trpc.admin.articles.useQuery(listInput);
  const { data: assigneeData = [] } = trpc.admin.editorialAssignees.useQuery();
  const assignees = assigneeData as EditorialAssignee[];

  const refresh = () => {
    utils.admin.articles.invalidate();
    utils.admin.stats.invalidate();
  };

  const setStatus = trpc.admin.setStatus.useMutation({
    onSuccess: (_data, variables) => {
      toast.success(
        variables.status === "published"
          ? "Nota publicada en el sitio"
          : variables.status === "semiaprobada"
            ? "Nota semiaprobada para trabajo editorial"
            : variables.status === "pending"
              ? "Nota devuelta a pendientes"
              : "Nota descartada"
      );
      refresh();
    },
    // The server refuses to publish a note with no cover; surfacing its own
    // message tells the editor what to do instead of a generic failure.
    onError: error =>
      toast.error(error.message || "No se pudo actualizar la nota"),
  });

  const setRating = trpc.admin.setRating.useMutation({
    onMutate: async ({ id, rating }) => {
      await utils.admin.articles.cancel(listInput);
      const previous = utils.admin.articles.getData(listInput);
      utils.admin.articles.setData(listInput, current =>
        current
          ? {
              ...current,
              items: current.items.map(row =>
                row.id === id ? { ...row, rating } : row
              ),
            }
          : current
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) {
        utils.admin.articles.setData(listInput, context.previous);
      }
      toast.error("No se pudo guardar la calificación");
    },
    onSettled: () => utils.admin.articles.invalidate(),
  });

  const setAssignee = trpc.admin.setAssignee.useMutation({
    onSuccess: (_result, variables) => {
      toast.success(
        variables.assignedToEmail
          ? "Nota asignada correctamente"
          : "Asignación eliminada"
      );
      refresh();
    },
    onError: error =>
      toast.error(error.message || "No se pudo actualizar la asignación"),
  });

  const removeArticle = trpc.admin.deleteArticle.useMutation({
    onSuccess: () => {
      toast.success("Nota eliminada");
      refresh();
    },
  });

  const approveAll = trpc.admin.approvePending.useMutation({
    onSuccess: result => {
      const skipped =
        result.sinImagen > 0
          ? ` ${result.sinImagen} ${
              result.sinImagen === 1 ? "quedo" : "quedaron"
            } en espera de imagen.`
          : "";
      toast.success(
        (result.approved > 0
          ? `${result.approved} notas públicadas.`
          : "Ninguna nota se publico.") + skipped
      );
      refresh();
    },
  });

  const items = data?.items ?? [];

  return (
    <AdminShell
      title="Cola de revisión"
      description="Apruebe, edite o descarte las notas generadas. La calificación 1-5 es interna y define el orden de la portada."
      actions={
        <>
          <Select
            value={section}
            onValueChange={value => setSection(value as "all" | SectionKey)}
          >
            <SelectTrigger className="w-[190px]">
              <SelectValue placeholder="Sección" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las secciones</SelectItem>
              {SECTION_LIST.map(item => (
                <SelectItem key={item.slug} value={item.slug}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant={reviewStatus === "pending" ? "default" : "outline"}
            onClick={() => setReviewStatus("pending")}
          >
            Pendientes
          </Button>
          <Button
            size="sm"
            variant={reviewStatus === "semiaprobada" ? "default" : "outline"}
            onClick={() => setReviewStatus("semiaprobada")}
          >
            Semiaprobadas
          </Button>
          {reviewStatus === "pending" && (
            <Button
              size="sm"
              variant="outline"
              disabled={approveAll.isPending || items.length === 0}
              onClick={() => approveAll.mutate({ minRating: 4 })}
            >
              {approveAll.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <CheckCheck />
              )}
              Publicar las de 4+
            </Button>
          )}
        </>
      }
    >
      {isLoading ? (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <div className="border border-dashed border-border bg-background px-6 py-16 text-center">
          <h2 className="clc-title text-xl">
            {reviewStatus === "semiaprobada"
              ? "No hay notas semiaprobadas"
              : "No hay notas pendientes"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {reviewStatus === "semiaprobada"
              ? "Use el toggle de semiaprobación en una nota pendiente para asignarla al equipo."
              : "Ejecute la automatización o cree una nota manualmente para llenar la cola."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/automatizacion">Ir a automatización</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/dashboard/noticias/nueva">Crear nota</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {items.length} {items.length === 1 ? "nota" : "notas"} en espera
          </p>
          {items.map(item => (
            <article
              key={item.id}
              className="grid gap-4 clc-panel p-4 md:grid-cols-[190px_1fr]"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-muted">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Link
                    href={`/dashboard/noticias/${item.id}`}
                    className="flex h-full flex-col items-center justify-center gap-1.5 border border-dashed border-primary/50 bg-primary/5 text-center transition-colors hover:bg-primary/10"
                  >
                    <ImagePlus className="h-5 w-5 text-primary" />
                    <span className="px-2 text-xs font-semibold leading-tight text-primary">
                      Subir la imagen
                    </span>
                  </Link>
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    N.º {item.numeroNota ?? "—"}
                  </span>
                  <Badge
                    variant="outline"
                    style={{
                      borderColor: SECTIONS[item.section as SectionKey]?.accent,
                      color: SECTIONS[item.section as SectionKey]?.accent,
                    }}
                  >
                    {SECTIONS[item.section as SectionKey]?.label ??
                      item.section}
                  </Badge>
                  <Badge variant="secondary" className="text-[0.65rem]">
                    {item.origin === "auto" ? "Generada por IA" : "Manual"}
                  </Badge>
                  {item.status === "semiaprobada" && (
                    <Badge className="bg-amber-600 text-[0.65rem] hover:bg-amber-600">
                      Semiaprobada
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {new Date(item.createdAt).toLocaleString("es-CR")}
                  </span>
                  {item.sourceName ? (
                    <span className="text-xs text-muted-foreground">
                      Fuente: {item.sourceName}
                    </span>
                  ) : null}
                </div>

                <h2 className="mt-2 clc-title text-xl leading-snug">
                  {item.title}
                </h2>
                <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
                <p className="mt-2 truncate text-xs text-muted-foreground/80">
                  /noticia/{item.slug}
                </p>

                {/*
                  Why this note is waiting. Without it the queue looks like an
                  unexplained backlog, and an editor cannot tell a note held
                  because of its outlet from one held because the verifier found
                  a problem.
                */}
                {item.factCheckNote ? (
                  <div className="mt-3 flex items-start gap-2 border-l-2 border-primary/60 bg-muted/50 px-3 py-2">
                    <Gavel className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.factCheckNote}
                    </p>
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <div>
                    <p className="kicker mb-1 text-muted-foreground">
                      Calificación interna
                    </p>
                    <RatingPicker
                      size="sm"
                      value={item.rating}
                      onChange={rating =>
                        setRating.mutate({ id: item.id, rating })
                      }
                    />
                  </div>

                  <div className="min-w-[210px]">
                    <p className="kicker mb-1 text-muted-foreground">
                      Responsable
                    </p>
                    <EditorialAssigneeSelect
                      assignees={assignees}
                      value={item.assignedToEmail}
                      disabled={setAssignee.isPending}
                      ariaLabel={`Responsable de ${item.title}`}
                      className="h-8 text-xs"
                      onChange={assignedToEmail =>
                        setAssignee.mutate({ id: item.id, assignedToEmail })
                      }
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Switch
                        checked={item.status === "semiaprobada"}
                        disabled={setStatus.isPending}
                        aria-label={`Semiaprobar ${item.title}`}
                        onCheckedChange={checked =>
                          setStatus.mutate({
                            id: item.id,
                            status: checked ? "semiaprobada" : "pending",
                          })
                        }
                      />
                      Lista para trabajar
                    </label>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/dashboard/noticias/${item.id}`}>
                        <Pencil />
                        Editar
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={setStatus.isPending}
                      onClick={() =>
                        setStatus.mutate({ id: item.id, status: "rejected" })
                      }
                    >
                      <X />
                      Descartar
                    </Button>
                    <Button
                      size="sm"
                      // No cover, no publication. The server enforces it too; this
                      // just keeps the editor from clicking into an error.
                      disabled={setStatus.isPending || !item.imageUrl}
                      title={
                        item.imageUrl
                          ? undefined
                          : "Suba la imagen relacionada antes de publicar"
                      }
                      onClick={() =>
                        setStatus.mutate({ id: item.id, status: "published" })
                      }
                    >
                      <Check />
                      Aprobar y públicar
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Eliminar"
                      disabled={removeArticle.isPending}
                      onClick={() => removeArticle.mutate({ id: item.id })}
                    >
                      <Trash2 className="text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
