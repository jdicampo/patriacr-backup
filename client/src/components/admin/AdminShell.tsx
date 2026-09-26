import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  BarChart3,
  Bot,
  ExternalLink,
  Inbox,
  Loader2,
  LogOut,
  Mail,
  Newspaper,
  PenSquare,
  Radio,
  Share2,
  Settings,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { startLogin } from "@/const";
import { LOGO_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { href: "/dashboard", label: "Resumen", icon: BarChart3 },
  { href: "/crearnoticia", label: "Crear noticia", icon: Radio },
  { href: "/dashboard/revision", label: "Cola de revisión", icon: Inbox },
  { href: "/dashboard/noticias", label: "Todas las notas", icon: Newspaper },
  { href: "/dashboard/noticias/nueva", label: "Nueva nota", icon: PenSquare },
  { href: "/dashboard/automatizacion", label: "Automatización", icon: Bot },
  { href: "/dashboard/redes", label: "Redes sociales", icon: Share2 },
  { href: "/dashboard/suscriptores", label: "Suscriptores", icon: Users },
  { href: "/dashboard/mensajes", label: "Mensajes", icon: Mail },
  { href: "/dashboard/configuracion", label: "Ajustes", icon: Settings },
];

const EDITOR_NAV = [
  { href: "/dashboard", label: "Mis notas asignadas", icon: Newspaper },
];

function CenteredCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <div className="w-full max-w-md border border-border bg-background p-8 text-center">
        {children}
      </div>
    </div>
  );
}

export function AdminShell({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const [location] = useLocation();
  const nav = user?.role === "editor" ? EDITOR_NAV : ADMIN_NAV;

  if (loading) {
    return (
      <CenteredCard>
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
        <p className="mt-3 text-sm text-muted-foreground">
          Verificando su acceso...
        </p>
      </CenteredCard>
    );
  }

  if (!isAuthenticated) {
    return (
      <CenteredCard>
        <img src={LOGO_URL} alt="PatriaCR" className="mx-auto h-16 w-auto" />
        <h1 className="mt-5 font-serif text-2xl font-bold">
          Acceso a la redacción
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Ingrese con su cuenta de Google para administrar las noticias,
          aprobarlas y calificarlas.
        </p>
        <Button className="clc-cta mt-6 w-full" onClick={() => startLogin()}>
          Continuar con Google
        </Button>
        <Link
          href="/"
          className="mt-4 inline-block text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          Volver al sitio
        </Link>
      </CenteredCard>
    );
  }

  if (user?.role !== "admin" && user?.role !== "editor") {
    return (
      <CenteredCard>
        <ShieldAlert className="mx-auto h-8 w-8 text-primary" />
        <h1 className="mt-4 font-serif text-2xl font-bold">
          Cuenta sin permisos
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          La cuenta <span className="font-medium">{user?.email}</span> no tiene
          acceso a la redacción. Pida al propietario del sitio que agregue este
          correo en Ajustes → Equipo editorial; el permiso queda activo en el
          siguiente inicio de sesión con Manus.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="outline" onClick={() => logout()}>
            <LogOut />
            Cerrar sesion
          </Button>
          <Button asChild variant="ghost">
            <Link href="/">Ir al sitio</Link>
          </Button>
        </div>
      </CenteredCard>
    );
  }

  if (
    user?.role === "editor" &&
    location !== "/dashboard" &&
    !location.startsWith("/dashboard/mis-notas/")
  ) {
    return (
      <CenteredCard>
        <ShieldAlert className="mx-auto h-8 w-8 text-primary" />
        <h1 className="mt-4 font-serif text-2xl font-bold">
          Vista restringida
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Su cuenta editorial solo puede ver y trabajar las notas que tenga
          asignadas.
        </p>
        <Button asChild className="mt-6">
          <Link href="/dashboard">Ver mis notas asignadas</Link>
        </Button>
      </CenteredCard>
    );
  }

  return (
    <div className="clc-dash flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--clc-line)] bg-[var(--clc-surface)] lg:flex">
        <div className="border-b border-[var(--clc-line)] px-5 py-4">
          <Link href="/dashboard">
            <img src={LOGO_URL} alt="PatriaCR" className="h-12 w-auto" />
          </Link>
          <p className="clc-kicker mt-2">Panel de redacción</p>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {nav.map(item => {
            const active =
              item.href === "/dashboard"
                ? location === "/dashboard"
                : location.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                data-active={active}
                className="clc-nav-item flex items-center gap-2.5 px-3 py-2 text-sm"
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-[var(--clc-line)] p-3">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="clc-nav-item flex items-center gap-2 px-3 py-2 text-sm"
          >
            <ExternalLink className="h-4 w-4" />
            Ver el sitio
          </a>
          <div className="mt-1 px-3 py-2">
            <p className="truncate text-sm font-medium">{user?.name}</p>
            <p className="truncate text-xs text-[var(--clc-muted)]">
              {user?.email}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start px-3 text-[var(--clc-muted)]"
            onClick={() => logout()}
          >
            <LogOut />
            Cerrar sesion
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile nav */}
        <div className="flex items-center gap-3 overflow-x-auto border-b border-[var(--clc-line)] bg-[var(--clc-surface)] px-4 py-2.5 lg:hidden">
          <img src={LOGO_URL} alt="PatriaCR" className="h-10 w-auto shrink-0" />
          {nav.map(item => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "shrink-0 whitespace-nowrap px-2 py-1 text-xs font-semibold uppercase tracking-wide",
                location === item.href
                  ? "clc-gradient-text"
                  : "text-[var(--clc-muted)]"
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <header className="border-b border-[var(--clc-line)] bg-[var(--clc-surface)] px-5 py-5 md:px-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="clc-title text-2xl md:text-3xl">{title}</h1>
              {description && (
                <p className="mt-1 max-w-2xl text-sm text-[var(--clc-muted)]">
                  {description}
                </p>
              )}
            </div>
            {actions && (
              <div className="flex items-center gap-2">{actions}</div>
            )}
          </div>
        </header>

        <main className="flex-1 px-5 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
