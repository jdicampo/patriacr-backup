/**
 * Control room for social distribution.
 *
 * The layout follows the operator's actual questions in order: is it on, is
 * Meta still accepting our token, what went out, and what failed. Settings sit
 * in the right column because they are changed rarely; the ledger takes the
 * wide column because it is read constantly.
 */
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Facebook,
  Instagram,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  INSTAGRAM_DAILY_HARD_LIMIT,
  SOCIAL_BACKLOG_MAX,
  SOCIAL_MAX_PER_DAY_MAX,
  SOCIAL_MAX_PER_DAY_MIN,
  SOCIAL_MIN_GAP_MAX,
  SOCIAL_MIN_GAP_MIN,
} from "@shared/sections";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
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
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";

type NetworkFilter = "todas" | "facebook" | "instagram";

const STATUS_LABEL: Record<string, string> = {
  posted: "Publicada",
  failed: "Fallo",
  pending: "En proceso",
  skipped: "Omitida",
};

const PHASE_LABEL: Record<string, string> = {
  backlog: "Historial",
  daily: "Diaria",
  manual: "Manual",
};

const fmtDate = (value: Date | string | null | undefined) =>
  value
    ? new Date(value).toLocaleString("es-CR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint?: string;
}) {
  return (
    <div className="border border-[var(--clc-line)] p-3">
      <p className="clc-kicker">{label}</p>
      <p className="mt-1 font-serif text-2xl font-bold">{value}</p>
      {hint && (
        <p className="mt-0.5 text-xs text-[var(--clc-muted)]">{hint}</p>
      )}
    </div>
  );
}

export default function Social() {
  const utils = trpc.useUtils();
  const [filter, setFilter] = useState<NetworkFilter>("todas");
  const [manualId, setManualId] = useState("");
  const [manualSearch, setManualSearch] = useState("");
  const [manualNetwork, setManualNetwork] = useState<
    "facebook" | "instagram"
  >("facebook");
  // Local mirrors of the numeric settings so typing does not fire a mutation on
  // every keystroke; they resync whenever the server value changes.
  const [maxPerDay, setMaxPerDay] = useState("18");
  const [minGap, setMinGap] = useState("20");
  const [minRating, setMinRating] = useState("4");
  const [siteUrl, setSiteUrl] = useState("https://patriacr.com");

  const overview = trpc.social.overview.useQuery(
    { limit: 40, network: filter === "todas" ? undefined : filter },
    { refetchInterval: 60_000 }
  );
  const credentials = trpc.social.credentials.useQuery(undefined, {
    staleTime: 5 * 60_000,
  });

  const settings = overview.data?.settings;

  useEffect(() => {
    if (!settings) return;
    setMaxPerDay(String(settings.maxPerDay));
    setMinGap(String(settings.minGapMinutes));
    setMinRating(String(settings.minRating));
    setSiteUrl(settings.siteUrl);
  }, [settings]);

  const update = trpc.social.updateSettings.useMutation({
    onSuccess: () => {
      utils.social.overview.invalidate();
      toast.success("Ajuste guardado");
    },
    onError: error => toast.error(error.message || "No se pudo guardar"),
  });

  const runNow = trpc.social.runNow.useMutation({
    onSuccess: result => {
      const posted = result.results.filter(r => r.status === "posted");
      const failed = result.results.filter(r => r.status === "failed");
      if (posted.length > 0) {
        toast.success(
          `Publicado en ${posted.map(r => r.network).join(" y ")}: ${
            posted[0]?.articleTitle ?? ""
          }`
        );
      } else if (failed.length > 0) {
        toast.error(failed[0]?.error ?? "La publicación falló");
      } else {
        toast.info(
          result.results[0]?.reason ?? "No había nada por publicar en este momento"
        );
      }
      utils.social.overview.invalidate();
    },
    onError: error => toast.error(error.message || "El ciclo no pudo correr"),
  });

  const publishOne = trpc.social.publishArticle.useMutation({
    onSuccess: result => {
      if (result.status === "posted") {
        toast.success(`Publicada en ${result.network}`);
        setManualId("");
      } else {
        toast.error(result.error ?? result.reason ?? "No se pudo publicar");
      }
      utils.social.overview.invalidate();
      utils.social.manualCandidates.invalidate();
    },
    onError: error => toast.error(error.message || "No se pudo publicar"),
  });

  // The picker beside the field: stories that are published, carry an image and
  // have not gone out on the chosen network yet.
  const candidates = trpc.social.manualCandidates.useQuery(
    {
      network: manualNetwork,
      limit: 20,
      search: manualSearch.trim() || undefined,
    },
    { staleTime: 60_000 }
  );

  const fb = overview.data?.stats.facebook;
  const ig = overview.data?.stats.instagram;
  const posts = overview.data?.posts ?? [];
  const probe = credentials.data;

  return (
    <AdminShell
      title="Redes sociales"
      description="Reparto automático a la Página de Facebook y a Instagram: el gancho va en la publicación y el enlace en el primer comentario."
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              utils.social.overview.invalidate();
              utils.social.credentials.invalidate();
            }}>
            <RefreshCw />
            Actualizar
          </Button>
          <Button
            size="sm"
            className="clc-cta"
            disabled={runNow.isPending}
            onClick={() => runNow.mutate({})}>
            {runNow.isPending ? <Loader2 className="animate-spin" /> : <Play />}
            Publicar ahora
          </Button>
        </>
      }>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="clc-panel p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="clc-title text-lg">Reparto automático</h2>
                <p className="mt-1 text-sm text-[var(--clc-muted)]">
                  Con esto encendido, el sitio publica solo: primero completa un
                  historial de {SOCIAL_BACKLOG_MAX} notas fuertes (una cada 30
                  minutos) y luego entra en operación diaria respetando la
                  separación mínima entre publicaciones.
                </p>
              </div>
              <Switch
                checked={settings?.enabled ?? false}
                onCheckedChange={checked =>
                  update.mutate({ socialEnabled: checked ? "true" : "false" })
                } />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between border border-[var(--clc-line)] p-3">
                <div className="flex items-center gap-2">
                  <Facebook className="h-4 w-4 text-[#1877F2]" />
                  <span className="text-sm font-medium">Facebook</span>
                </div>
                <Switch
                  checked={settings?.toFacebook ?? false}
                  onCheckedChange={checked =>
                    update.mutate({
                      socialToFacebook: checked ? "true" : "false",
                    })
                  } />
              </div>
              <div className="flex items-center justify-between border border-[var(--clc-line)] p-3">
                <div className="flex items-center gap-2">
                  <Instagram className="h-4 w-4 text-[#E4405F]" />
                  <span className="text-sm font-medium">Instagram</span>
                </div>
                <Switch
                  checked={settings?.toInstagram ?? false}
                  onCheckedChange={checked =>
                    update.mutate({
                      socialToInstagram: checked ? "true" : "false",
                    })
                  } />
              </div>
            </div>
          </section>

          <section className="clc-panel p-5">
            <h2 className="clc-title text-lg">Cómo va el reparto</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <Facebook className="h-4 w-4 text-[#1877F2]" />
                  Facebook
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <StatCard label="Publicadas" value={fb?.posted ?? 0} />
                  <StatCard
                    label="Ultimas 24 h"
                    value={fb?.last24h ?? 0}
                    hint={`tope ${settings?.maxPerDay ?? 18}`} />
                  <StatCard
                    label="Historial"
                    value={`${fb?.backlogPosted ?? 0}/${
                      settings?.backlogTarget ?? SOCIAL_BACKLOG_MAX
                    }`} />
                  <StatCard label="Fallos" value={fb?.failed ?? 0} />
                </div>
              </div>
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <Instagram className="h-4 w-4 text-[#E4405F]" />
                  Instagram
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <StatCard label="Publicadas" value={ig?.posted ?? 0} />
                  <StatCard
                    label="Ultimas 24 h"
                    value={ig?.last24h ?? 0}
                    hint={`limite Meta ${INSTAGRAM_DAILY_HARD_LIMIT}`} />
                  <StatCard
                    label="Historial"
                    value={`${ig?.backlogPosted ?? 0}/${
                      settings?.backlogTarget ?? SOCIAL_BACKLOG_MAX
                    }`} />
                  <StatCard label="Fallos" value={ig?.failed ?? 0} />
                </div>
              </div>
            </div>
          </section>

          <section className="clc-panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="clc-title text-lg">Bitácora de publicaciones</h2>
              <Select
                value={filter}
                onValueChange={value => setFilter(value as NetworkFilter)}>
                <SelectTrigger className="w-[170px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Las dos redes</SelectItem>
                  <SelectItem value="facebook">Solo Facebook</SelectItem>
                  <SelectItem value="instagram">Solo Instagram</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {overview.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[var(--clc-muted)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando la bitácora...
              </div>
            ) : posts.length === 0 ? (
              <p className="py-8 text-sm text-[var(--clc-muted)]">
                Todavía no hay publicaciones registradas. Encienda el reparto o
                use "Publicar ahora" para hacer la primera.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--clc-line)]">
                {posts.map(post => (
                  <li key={post.id} className="py-3">
                    <div className="flex items-start gap-3">
                      {post.network === "facebook" ? (
                        <Facebook className="mt-0.5 h-4 w-4 shrink-0 text-[#1877F2]" />
                      ) : (
                        <Instagram className="mt-0.5 h-4 w-4 shrink-0 text-[#E4405F]" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">
                            {post.articleTitle ?? `Nota #${post.articleId}`}
                          </span>
                          <Badge
                            variant={
                              post.status === "posted"
                                ? "default"
                                : post.status === "failed"
                                  ? "destructive"
                                  : "secondary"
                            }>
                            {STATUS_LABEL[post.status] ?? post.status}
                          </Badge>
                          <Badge variant="outline">
                            {PHASE_LABEL[post.phase] ?? post.phase}
                          </Badge>
                          {post.status === "posted" &&
                            (post.commentPosted ? (
                              <span className="flex items-center gap-1 text-xs text-[var(--clc-muted)]">
                                <MessageSquare className="h-3 w-3" />
                                enlace en comentario
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-xs text-amber-600">
                                <AlertTriangle className="h-3 w-3" />
                                sin comentario
                              </span>
                            ))}
                        </div>
                        {post.hookText && (
                          <p className="mt-1 whitespace-pre-line text-sm text-[var(--clc-muted)]">
                            {post.hookText}
                          </p>
                        )}
                        {post.error && (
                          <p className="mt-1 text-xs text-destructive">
                            {post.error}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--clc-muted)]">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {fmtDate(post.postedAt ?? post.createdAt)}
                          </span>
                          {post.articleSlug && (
                            <a
                              href={`/noticia/${post.articleSlug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-1 underline underline-offset-2">
                              <ExternalLink className="h-3 w-3" />
                              ver la nota
                            </a>
                          )}
                          <span>nota #{post.articleId}</span>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="clc-panel p-5">
            <h2 className="clc-title text-lg">Conexión con Meta</h2>
            {credentials.isLoading ? (
              <div className="mt-3 flex items-center gap-2 text-sm text-[var(--clc-muted)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Consultando...
              </div>
            ) : (
              <div className="mt-3 space-y-2 text-sm">
                <p className="flex items-center gap-2">
                  {probe?.facebookReady ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-destructive" />
                  )}
                  Página:{" "}
                  <span className="font-medium">
                    {probe?.pageName ?? "sin conectar"}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  {probe?.instagramReady ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-[var(--clc-muted)]" />
                  )}
                  Instagram:{" "}
                  <span className="font-medium">
                    {probe?.instagramUsername
                      ? `@${probe.instagramUsername}`
                      : "sin vincular"}
                  </span>
                </p>
                {probe?.error && (
                  <p className="text-xs text-destructive">{probe.error}</p>
                )}
                {probe?.tokenStatus && (
                  <div
                    className={
                      probe.tokenStatus.level === "expired"
                        ? "rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                        : probe.tokenStatus.level === "warning"
                          ? "rounded-md border border-amber-400/50 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                          : "rounded-md border border-[var(--clc-border)] px-3 py-2 text-xs text-[var(--clc-muted)]"
                    }>
                    <p className="flex items-start gap-2">
                      {probe.tokenStatus.level === "expired" ? (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      ) : probe.tokenStatus.level === "warning" ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      ) : probe.tokenStatus.level === "permanent" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : (
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{probe.tokenStatus.message}</span>
                    </p>
                    {(probe.tokenStatus.level === "warning" ||
                      probe.tokenStatus.level === "expired") && (
                      <p className="mt-1.5 pl-5.5">
                        Los pasos para generar el token permanente están en la
                        guía GUIA-REDES.md del proyecto.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="clc-panel p-5">
            <h2 className="clc-title text-lg">Límites</h2>
            <div className="mt-4 space-y-4">
              <div>
                <Label htmlFor="maxPerDay">Publicaciones por día</Label>
                <Input
                  id="maxPerDay"
                  type="number"
                  min={SOCIAL_MAX_PER_DAY_MIN}
                  max={SOCIAL_MAX_PER_DAY_MAX}
                  value={maxPerDay}
                  onChange={event => setMaxPerDay(event.target.value)}
                  onBlur={() => {
                    const value = Number(maxPerDay);
                    if (
                      Number.isFinite(value) &&
                      value !== settings?.maxPerDay
                    ) {
                      update.mutate({ socialMaxPerDay: Math.round(value) });
                    }
                  }}
                  className="mt-1.5" />
                <p className="mt-1 text-xs text-[var(--clc-muted)]">
                  Entre {SOCIAL_MAX_PER_DAY_MIN} y {SOCIAL_MAX_PER_DAY_MAX} por
                  red.
                </p>
              </div>
              <div>
                <Label htmlFor="minGap">Separación mínima (minutos)</Label>
                <Input
                  id="minGap"
                  type="number"
                  min={SOCIAL_MIN_GAP_MIN}
                  max={SOCIAL_MIN_GAP_MAX}
                  value={minGap}
                  onChange={event => setMinGap(event.target.value)}
                  onBlur={() => {
                    const value = Number(minGap);
                    if (
                      Number.isFinite(value) &&
                      value !== settings?.minGapMinutes
                    ) {
                      update.mutate({ socialMinGapMinutes: Math.round(value) });
                    }
                  }}
                  className="mt-1.5" />
              </div>
              <div>
                <Label htmlFor="minRating">Calificación mínima</Label>
                <Input
                  id="minRating"
                  type="number"
                  min={1}
                  max={5}
                  value={minRating}
                  onChange={event => setMinRating(event.target.value)}
                  onBlur={() => {
                    const value = Number(minRating);
                    if (
                      Number.isFinite(value) &&
                      value !== settings?.minRating
                    ) {
                      update.mutate({ socialMinRating: Math.round(value) });
                    }
                  }}
                  className="mt-1.5" />
                <p className="mt-1 text-xs text-[var(--clc-muted)]">
                  Solo se reparten notas con esta calificación o mayor.
                </p>
              </div>
              <div>
                <Label htmlFor="siteUrl">Dominio de los enlaces</Label>
                <Input
                  id="siteUrl"
                  value={siteUrl}
                  onChange={event => setSiteUrl(event.target.value)}
                  onBlur={() => {
                    if (siteUrl.trim() && siteUrl !== settings?.siteUrl) {
                      update.mutate({ socialSiteUrl: siteUrl.trim() });
                    }
                  }}
                  className="mt-1.5" />
              </div>
              <div className="flex items-center justify-between border-t border-[var(--clc-line)] pt-4">
                <div>
                  <p className="text-sm font-medium">Enlace en comentario</p>
                  <p className="text-xs text-[var(--clc-muted)]">
                    Recomendado: el alcance cae si el enlace va en el texto.
                  </p>
                </div>
                <Switch
                  checked={settings?.linkInComment ?? true}
                  onCheckedChange={checked =>
                    update.mutate({
                      socialLinkInComment: checked ? "true" : "false",
                    })
                  } />
              </div>
            </div>
          </section>

          <section className="clc-panel p-5">
            <h2 className="clc-title text-lg">Publicar una nota</h2>
            <p className="mt-1 text-xs text-[var(--clc-muted)]">
              Envía una nota puntual de inmediato, sin esperar la separación
              mínima ni contar contra el historial.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <Label htmlFor="manualId">Número de la nota</Label>
                <p className="mt-1 text-xs text-[var(--clc-muted)]">
                  Escriba el número consecutivo que aparece junto al titular en
                  el panel de noticias, por ejemplo 190. También puede tocarlo en
                  la lista de abajo.
                </p>
                <Input
                  id="manualId"
                  inputMode="numeric"
                  placeholder="por ejemplo 190"
                  value={manualId}
                  onChange={event => setManualId(event.target.value)}
                  className="mt-1.5" />
              </div>
              <Select
                value={manualNetwork}
                onValueChange={value =>
                  setManualNetwork(value as "facebook" | "instagram")
                }>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="facebook">Facebook</SelectItem>
                  <SelectItem value="instagram">Instagram</SelectItem>
                </SelectContent>
              </Select>
              <Button
                className="clc-cta w-full"
                disabled={
                  publishOne.isPending || !/^\d+$/.test(manualId.trim())
                }
                onClick={() =>
                  publishOne.mutate({
                    articleId: Number(manualId.trim()),
                    network: manualNetwork,
                  })
                }>
                {publishOne.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Send />
                )}
                Publicar esta nota
              </Button>

              <div className="border-t border-[var(--clc-line)] pt-3">
                <p className="clc-kicker">
                  Notas disponibles para{" "}
                  {manualNetwork === "facebook" ? "Facebook" : "Instagram"}
                </p>
                <p className="mt-1 text-[11px] text-[var(--clc-muted)]">
                  Las más recientes primero. Si la que busca no aparece, escriba
                  su número o parte del titular.
                </p>
                <Input
                  value={manualSearch}
                  onChange={event => setManualSearch(event.target.value)}
                  placeholder="Buscar por número o titular"
                  className="mt-2 h-8 text-xs" />
                {candidates.isLoading ? (
                  <p className="mt-2 flex items-center gap-2 text-xs text-[var(--clc-muted)]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Cargando la lista...
                  </p>
                ) : (candidates.data?.length ?? 0) === 0 ? (
                  <p className="mt-2 text-xs text-[var(--clc-muted)]">
                    {manualSearch.trim()
                      ? "Ninguna nota disponible coincide con esa búsqueda."
                      : "No hay notas pendientes: todas las publicadas con imagen ya salieron en esta red."}
                  </p>
                ) : (
                  <ul className="mt-2 max-h-72 divide-y divide-[var(--clc-line)] overflow-y-auto">
                    {candidates.data?.map(item => {
                      const numero = item.numero ?? item.id;
                      const selected = manualId.trim() === String(numero);
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => setManualId(String(numero))}
                            className={`flex w-full items-start gap-2 px-1 py-2 text-left transition-colors duration-150 hover:bg-[var(--clc-line)]/40 ${
                              selected ? "bg-[var(--clc-line)]/60" : ""
                            }`}>
                            <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums">
                              #{numero}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium">
                                {item.title}
                              </span>
                              <span className="block text-[11px] text-[var(--clc-muted)]">
                                {item.section} · calificación {item.rating} ·{" "}
                                {fmtDate(item.publishedAt)}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
