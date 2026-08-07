import { useState } from "react";
import { Link } from "wouter";
import {
  SECTIONS,
  SECTION_LIST,
  type SectionKey,
} from "@shared/sections";
import {
  Check,
  CheckCheck,
  Gavel,
  Loader2,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { RatingPicker } from "@/components/admin/RatingPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const utils = trpc.useUtils();

  const { data, isLoading } = trpc.admin.articles.useQuery({
    status: "pending",
    section: section === "all" ? undefined : section,
    page: 1,
    pageSize: 60,
  });

  const refresh = () => {
    utils.admin.articles.invalidate();
    utils.admin.stats.invalidate();
  };

  const setStatus = trpc.admin.setStatus.useMutation({
    onSuccess: (_data, variables) => {
      toast.success(
        variables.status === "published"
          ? "Nota públicada en el sitio"
          : "Nota descartada"
      );
      refresh();
    },
    onError: () => toast.error("No se pudo actualizar la nota"),
  });

  const setRating = trpc.admin.setRating.useMutation({
    onSuccess: () => utils.admin.articles.invalidate(),
    onError: () => toast.error("No se pudo guardar la calificación"),
  });

  const removeArticle = trpc.admin.deleteArticle.useMutation({
    onSuccess: () => {
      toast.success("Nota eliminada");
      refresh();
    },
  });

  const approveAll = trpc.admin.approvePending.useMutation({
    onSuccess: result => {
      toast.success(
        result.approved > 0
          ? `${result.approved} notas públicadas`
          : "Ninguna nota alcanzo la calificación minima"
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
            onValueChange={value => setSection(value as "all" | SectionKey)}>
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
            variant="outline"
            disabled={approveAll.isPending || items.length === 0}
            onClick={() => approveAll.mutate({ minRating: 4 })}>
            {approveAll.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <CheckCheck />
            )}
            Publicar las de 4+
          </Button>
        </>
      }>
      {isLoading ? (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <div className="border border-dashed border-border bg-background px-6 py-16 text-center">
          <h2 className="clc-title text-xl">
            No hay notas pendientes
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Ejecute la automatización o cree una nota manualmente para llenar la
            cola.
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
              className="grid gap-4 clc-panel p-4 md:grid-cols-[190px_1fr]">
              <div className="aspect-[16/10] w-full overflow-hidden bg-muted">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    Sin imagen
                  </div>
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
                    }}>
                    {SECTIONS[item.section as SectionKey]?.label ?? item.section}
                  </Badge>
                  <Badge variant="secondary" className="text-[0.65rem]">
                    {item.origin === "auto" ? "Generada por IA" : "Manual"}
                  </Badge>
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
                      disabled={setRating.isPending}
                      onChange={rating =>
                        setRating.mutate({ id: item.id, rating })
                      } />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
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
                      }>
                      <X />
                      Descartar
                    </Button>
                    <Button
                      size="sm"
                      disabled={setStatus.isPending}
                      onClick={() =>
                        setStatus.mutate({ id: item.id, status: "published" })
                      }>
                      <Check />
                      Aprobar y públicar
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Eliminar"
                      disabled={removeArticle.isPending}
                      onClick={() => removeArticle.mutate({ id: item.id })}>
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
