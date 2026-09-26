import { Link } from "wouter";
import {
  CheckCircle2,
  FilePenLine,
  Loader2,
  Newspaper,
  PenSquare,
} from "lucide-react";
import {
  ARTICLE_STATUS_LABELS,
  SECTIONS,
  type ArticleStatus,
  type SectionKey,
} from "@shared/sections";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

export default function AssignedNotes() {
  const { data, isLoading } = trpc.editor.assignedArticles.useQuery({
    page: 1,
    pageSize: 100,
  });
  const items = data?.items ?? [];

  return (
    <AdminShell
      title="Mis notas asignadas"
      description="Aquí aparecen únicamente las notas que el administrador le asignó para trabajar."
      actions={
        <Button asChild size="sm">
          <Link href="/dashboard/mis-notas/nueva">
            <PenSquare />
            Nueva nota
          </Link>
        </Button>
      }
    >
      {isLoading ? (
        <div className="flex min-h-[35vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <section className="clc-panel flex min-h-[35vh] flex-col items-center justify-center px-6 py-16 text-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          <h2 className="mt-4 clc-title text-xl">No tiene notas asignadas</h2>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Cuando un administrador le asigne una nota, aparecerá aquí de forma
            automática.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {items.length}{" "}
            {items.length === 1 ? "nota asignada" : "notas asignadas"}
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            {items.map(item => (
              <article key={item.id} className="clc-panel flex flex-col p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[0.65rem]">
                    {SECTIONS[item.section as SectionKey]?.label ??
                      item.section}
                  </Badge>
                  <Badge variant="secondary" className="text-[0.65rem]">
                    {ARTICLE_STATUS_LABELS[item.status as ArticleStatus] ??
                      item.status}
                  </Badge>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">
                    N.º {item.numeroNota ?? "—"}
                  </span>
                </div>
                <h2 className="mt-3 clc-title text-xl leading-snug">
                  {item.title}
                </h2>
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  Asignada{" "}
                  {item.assignedAt
                    ? new Date(item.assignedAt).toLocaleString("es-CR")
                    : "recientemente"}
                </p>
                <div className="mt-5">
                  <Button asChild size="sm">
                    <Link href={`/dashboard/mis-notas/${item.id}`}>
                      <FilePenLine />
                      Trabajar nota
                    </Link>
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
