import { useState } from "react";
import { Link } from "wouter";
import {
  CalendarDays,
  ExternalLink,
  Link2Off,
  Loader2,
  Pencil,
  PenSquare,
  Search,
} from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

const STATUS_LABEL: Record<ArticleStatus, string> = {
  pending: "Pendiente",
  semiaprobada: "Semiaprobada",
  trabajada: "Trabajada",
  published: "Publicada",
  rejected: "Descartada",
};

/** Calendar day (YYYY-MM-DD) shortcuts for the date filter. */
const dayOffset = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toLocaleDateString("en-CA");
};

const DATE_PRESETS: { label: string; from: string; to: string }[] = [
  { label: "Hoy", from: dayOffset(0), to: dayOffset(0) },
  { label: "Ayer", from: dayOffset(1), to: dayOffset(1) },
  { label: "Últimos 7 días", from: dayOffset(6), to: dayOffset(0) },
  { label: "Últimos 30 días", from: dayOffset(29), to: dayOffset(0) },
];

export default function ArticleList() {
  const [status, setStatus] = useState<"all" | ArticleStatus>("all");
  const [section, setSection] = useState<"all" | SectionKey>("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const utils = trpc.useUtils();

  // Held in one object so the mutation can address the exact cache entry this
  // table is reading. `invalidate()` with no argument matched nothing here, so the
  // list kept rendering the stale rating and the stars appeared frozen.
  const listInput = {
    status: status === "all" ? undefined : status,
    section: section === "all" ? undefined : section,
    assignee:
      assigneeFilter === "all" || assigneeFilter === "unassigned"
        ? undefined
        : assigneeFilter,
    unassigned: assigneeFilter === "unassigned" ? true : undefined,
    search: search.trim() || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
    pageSize,
  };

  const { data, isLoading } = trpc.admin.articles.useQuery(listInput);
  const { data: assigneeData = [] } = trpc.admin.editorialAssignees.useQuery();
  const assignees = assigneeData as EditorialAssignee[];

  const setRating = trpc.admin.setRating.useMutation({
    // Paint the new value at once: the star is a direct manipulation and waiting
    // for a round trip reads as a dead control.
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

  const setArticleStatus = trpc.admin.setStatus.useMutation({
    onSuccess: () => {
      utils.admin.articles.invalidate();
      utils.admin.stats.invalidate();
      toast.success("Estado actualizado");
    },
  });

  const setArticleAssignee = trpc.admin.setAssignee.useMutation({
    onMutate: async ({ id, assignedToEmail }) => {
      await utils.admin.articles.cancel(listInput);
      const previous = utils.admin.articles.getData(listInput);
      utils.admin.articles.setData(listInput, current =>
        current
          ? {
              ...current,
              items: current.items.map(row =>
                row.id === id
                  ? {
                      ...row,
                      assignedToEmail,
                      assignedAt: assignedToEmail ? new Date() : null,
                    }
                  : row
              ),
            }
          : current
      );
      return { previous };
    },
    onSuccess: (_result, variables) =>
      toast.success(
        variables.assignedToEmail
          ? "Nota asignada correctamente"
          : "Asignación eliminada"
      ),
    onError: (error, _vars, context) => {
      if (context?.previous) {
        utils.admin.articles.setData(listInput, context.previous);
      }
      toast.error(error.message || "No se pudo actualizar la asignación");
    },
    onSettled: () => utils.admin.articles.invalidate(),
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <AdminShell
      title="Todas las notas"
      description="Busque, filtre, recalifique y publique cualquier nota del archivo."
      actions={
        <Button asChild size="sm" className="clc-cta">
          <Link href="/dashboard/noticias/nueva">
            <PenSquare />
            Nueva nota
          </Link>
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              placeholder="Buscar por título o descripción"
              className="pl-8"
              onChange={event => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={status}
            onValueChange={value => {
              setStatus(value as "all" | ArticleStatus);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Estado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              <SelectItem value="pending">Pendientes</SelectItem>
              <SelectItem value="semiaprobada">Semiaprobadas</SelectItem>
              <SelectItem value="trabajada">Trabajadas</SelectItem>
              <SelectItem value="published">Publicadas</SelectItem>
              <SelectItem value="rejected">Descartadas</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={section}
            onValueChange={value => {
              setSection(value as "all" | SectionKey);
              setPage(1);
            }}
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
          <Select
            value={assigneeFilter}
            onValueChange={value => {
              setAssigneeFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[210px]">
              <SelectValue placeholder="Responsable" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las personas</SelectItem>
              <SelectItem value="unassigned">Sin asignar</SelectItem>
              {assignees.map(editor => (
                <SelectItem key={editor.email} value={editor.email}>
                  {editor.name?.trim() || editor.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Date range filter. Editors mostly want "what came in today", so the
            presets sit next to the raw inputs instead of behind a calendar. */}
        <div className="flex flex-wrap items-center gap-2 border border-border bg-muted/30 px-3 py-2">
          <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5" />
            Fecha
          </span>
          <Input
            type="date"
            value={from}
            max={to || undefined}
            aria-label="Desde"
            className="h-8 w-[150px] text-xs"
            onChange={event => {
              setFrom(event.target.value);
              setPage(1);
            }}
          />
          <span className="text-xs text-muted-foreground">a</span>
          <Input
            type="date"
            value={to}
            min={from || undefined}
            aria-label="Hasta"
            className="h-8 w-[150px] text-xs"
            onChange={event => {
              setTo(event.target.value);
              setPage(1);
            }}
          />
          <div className="flex flex-wrap gap-1">
            {DATE_PRESETS.map(preset => {
              const active = from === preset.from && to === preset.to;
              return (
                <Button
                  key={preset.label}
                  size="sm"
                  variant={active ? "default" : "outline"}
                  className="h-8 text-xs"
                  onClick={() => {
                    setFrom(preset.from);
                    setTo(preset.to);
                    setPage(1);
                  }}
                >
                  {preset.label}
                </Button>
              );
            })}
            {(from || to) && (
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setPage(1);
                }}
              >
                Limpiar
              </Button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <p className="border border-dashed border-border bg-background px-6 py-14 text-center text-sm text-muted-foreground">
            No hay notas que coincidan con el filtro.
          </p>
        ) : (
          <div className="clc-panel">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[64px]">N.º</TableHead>
                  <TableHead className="min-w-[280px]">Nota</TableHead>
                  <TableHead className="min-w-[190px]">
                    Fuente original
                  </TableHead>
                  <TableHead>Sección</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Calificación</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map(item => (
                  <TableRow key={item.id}>
                    <TableCell className="align-top font-mono text-xs text-muted-foreground">
                      {item.numeroNota ?? "—"}
                    </TableCell>
                    <TableCell>
                      <p className="clc-title text-sm  leading-snug">
                        <span className="inline-flex items-center gap-2">
                          {item.status === "trabajada" && (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.15)]"
                              aria-label="Nota trabajada"
                              title="Trabajada"
                            />
                          )}
                          {item.title}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(item.createdAt).toLocaleDateString("es-CR")} ·{" "}
                        {item.origin === "auto" ? "IA" : "Manual"}
                      </p>
                    </TableCell>
                    {/* Origin link, so every story can be verified against the
                        outlet that actually reported it. */}
                    <TableCell className="align-top">
                      {item.sourceUrl ? (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={item.sourceUrl}
                          className="group inline-flex max-w-[220px] flex-col gap-0.5"
                        >
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary underline decoration-dotted underline-offset-2 group-hover:decoration-solid">
                            {item.sourceName ?? "Ver origen"}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </span>
                          <span className="truncate text-[0.65rem] text-muted-foreground">
                            {item.sourceUrl.replace(/^https?:\/\//, "")}
                          </span>
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[0.7rem] text-muted-foreground">
                          <Link2Off className="h-3 w-3" />
                          Sin enlace
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[0.65rem]">
                        {SECTIONS[item.section as SectionKey]?.label ??
                          item.section}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1.5">
                        <Select
                          value={item.status}
                          onValueChange={value =>
                            setArticleStatus.mutate({
                              id: item.id,
                              status: value as ArticleStatus,
                            })
                          }
                        >
                          <SelectTrigger className="h-8 w-[140px] text-xs">
                            <SelectValue>
                              {STATUS_LABEL[item.status as ArticleStatus]}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">Pendiente</SelectItem>
                            <SelectItem value="semiaprobada">
                              Semiaprobada
                            </SelectItem>
                            <SelectItem value="trabajada">Trabajada</SelectItem>
                            <SelectItem value="published">Publicada</SelectItem>
                            <SelectItem value="rejected">Descartada</SelectItem>
                          </SelectContent>
                        </Select>
                        {(item.status === "pending" ||
                          item.status === "semiaprobada") && (
                          <label className="flex cursor-pointer items-center gap-1.5 text-[0.65rem] font-medium text-muted-foreground">
                            <Switch
                              checked={item.status === "semiaprobada"}
                              disabled={setArticleStatus.isPending}
                              aria-label={`Semiaprobar ${item.title}`}
                              onCheckedChange={checked =>
                                setArticleStatus.mutate({
                                  id: item.id,
                                  status: checked ? "semiaprobada" : "pending",
                                })
                              }
                            />
                            Lista para trabajar
                          </label>
                        )}
                        <div className="border-t border-border/70 pt-2">
                          <p className="mb-1 text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
                            Asignar responsable
                          </p>
                          <EditorialAssigneeSelect
                            assignees={assignees}
                            value={item.assignedToEmail}
                            disabled={setArticleAssignee.isPending}
                            ariaLabel={`Responsable de ${item.title}`}
                            className="h-8 w-[180px] text-xs"
                            onChange={assignedToEmail =>
                              setArticleAssignee.mutate({
                                id: item.id,
                                assignedToEmail,
                              })
                            }
                          />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <RatingPicker
                        size="sm"
                        value={item.rating}
                        // Not gated on isPending: one slow save used to freeze the
                        // stars of every row in the table.
                        onChange={rating =>
                          setRating.mutate({ id: item.id, rating })
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="icon">
                          <Link
                            href={`/dashboard/noticias/${item.id}`}
                            aria-label="Editar"
                          >
                            <Pencil />
                          </Link>
                        </Button>
                        {item.status === "published" && (
                          <Button asChild variant="ghost" size="icon">
                            <a
                              href={`/noticia/${item.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="Ver públicada"
                            >
                              <ExternalLink />
                            </a>
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Página {page} de {totalPages} · {total} notas
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(current => current - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage(current => current + 1)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
