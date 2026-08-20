import { Link } from "wouter";
import {
  Bot,
  CheckCheck,
  Inbox,
  Loader2,
  Mail,
  Newspaper,
  PenSquare,
  Users,
} from "lucide-react";
import { SECTIONS, type SectionKey } from "@shared/sections";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

function StatCard({
  label,
  value,
  icon: Icon,
  href,
  tone = "default",
  greenIndicator = false,
}: {
  label: string;
  value: number;
  icon: typeof Inbox;
  href: string;
  tone?: "default" | "alert";
  greenIndicator?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group clc-panel p-5 transition-colors hover:border-foreground">
      <div className="flex items-start justify-between">
        <p className="kicker text-muted-foreground">{label}</p>
        <div className="flex items-center gap-2">
          {greenIndicator && value > 0 && (
            <span
              className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.15)]"
              aria-label="Hay notas trabajadas"
              title="Notas trabajadas" />
          )}
          <Icon
            className={
              tone === "alert" && value > 0
                ? "h-4 w-4 text-primary"
                : "h-4 w-4 text-muted-foreground/60"
            } />
        </div>
      </div>
      <p className="mt-3 clc-title text-3xl ">{value}</p>
    </Link>
  );
}

export default function AdminOverview() {
  const { data: stats, isLoading } = trpc.admin.stats.useQuery();
  const { data: pending } = trpc.admin.articles.useQuery({
    status: "pending",
    page: 1,
    pageSize: 6,
  });
  const { data: runs } = trpc.admin.automationRuns.useQuery();

  return (
    <AdminShell
      title="Resumen de la redacción"
      description="Estado general del portal, cola de aprobación y actividad de la automatización."
      actions={
        <>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/noticias/nueva">
              <PenSquare />
              Nueva nota
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/dashboard/revision">
              <Inbox />
              Revisar pendientes
            </Link>
          </Button>
        </>
      }>
      {isLoading ? (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Pendientes de aprobar"
              value={stats?.pending ?? 0}
              icon={Inbox}
              href="/dashboard/revision"
              tone="alert" />
            <StatCard
              label="Semiaprobadas"
              value={stats?.semiApproved ?? 0}
              icon={CheckCheck}
              href="/dashboard/noticias" />
            <StatCard
              label="Trabajadas"
              value={stats?.worked ?? 0}
              icon={CheckCheck}
              href="/dashboard/noticias"
              greenIndicator />
            <StatCard
              label="Publicadas"
              value={stats?.published ?? 0}
              icon={Newspaper}
              href="/dashboard/noticias" />
            <StatCard
              label="Publicadas hoy"
              value={stats?.publishedToday ?? 0}
              icon={Bot}
              href="/dashboard/automatizacion" />
            <StatCard
              label="Suscriptores activos"
              value={stats?.subscribers ?? 0}
              icon={Users}
              href="/dashboard/suscriptores" />
            <StatCard
              label="Mensajes sin leer"
              value={stats?.unreadMessages ?? 0}
              icon={Mail}
              href="/dashboard/mensajes"
              tone="alert" />
            <StatCard
              label="Descartadas"
              value={stats?.rejected ?? 0}
              icon={Newspaper}
              href="/dashboard/noticias" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="clc-panel">
              <header className="flex items-center justify-between border-b border-border px-5 py-3">
                <h2 className="clc-title text-lg">
                  Últimas notas pendientes
                </h2>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard/revision">Ver todas</Link>
                </Button>
              </header>
              <div className="divide-y divide-border">
                {(pending?.items ?? []).length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                    No hay notas esperando aprobación.
                  </p>
                ) : (
                  (pending?.items ?? []).map(item => (
                    <Link
                      key={item.id}
                      href={`/dashboard/noticias/${item.id}`}
                      className="block px-5 py-3 transition-colors hover:bg-muted/50">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[0.65rem]">
                          {SECTIONS[item.section as SectionKey]?.label ??
                            item.section}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {item.origin === "auto" ? "Automática" : "Manual"}
                        </span>
                      </div>
                      <p className="mt-1.5 clc-title text-base  leading-snug">
                        {item.title}
                      </p>
                    </Link>
                  ))
                )}
              </div>
            </section>

            <section className="clc-panel">
              <header className="flex items-center justify-between border-b border-border px-5 py-3">
                <h2 className="clc-title text-lg">
                  Corridas de automatización
                </h2>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard/automatizacion">Administrar</Link>
                </Button>
              </header>
              <div className="divide-y divide-border">
                {(runs ?? []).length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                    Todavía no se ha ejecutado la automatización.
                  </p>
                ) : (
                  (runs ?? []).slice(0, 6).map(run => (
                    <div
                      key={run.id}
                      className="flex items-center justify-between px-5 py-3">
                      <div>
                        <p className="text-sm font-medium capitalize">
                          {run.slot}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(run.startedAt).toLocaleString("es-CR")}
                        </p>
                      </div>
                      <div className="text-right">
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
                        <p className="mt-1 text-xs text-muted-foreground">
                          {run.articlesCreated} notas
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
