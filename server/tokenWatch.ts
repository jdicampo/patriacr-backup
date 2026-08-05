/**
 * Owner-facing warning for the Meta Page token.
 *
 * The panel already shows a countdown, but nobody watches a panel all day. The
 * newsroom owner asked to be told five days ahead, so the social cron — which
 * already runs every ten minutes — doubles as the watchdog.
 *
 * Two properties matter here:
 *
 * 1. **It must not spam.** A ten-minute cron inside a five-day window would
 *    send ~720 notifications. The last notified state is stored in `siteConfig`
 *    and a new notification only goes out when the day count actually changes
 *    (or the level does), so the owner gets at most one message per day.
 * 2. **It must never break publishing.** Any failure here is swallowed: a
 *    notification problem is not a reason to abort a social tick.
 */
import { describeTokenExpiry, type TokenExpiryStatus } from "../shared/tokenExpiry";
import { CONFIG_KEYS } from "../shared/sections";
import { getConfigMap, setConfigValues } from "./newsroomDb";
import { notifyOwner } from "./_core/notification";
import { fetchTokenExpiry } from "./socialMeta";

/** Marker persisted between runs: level plus day count, e.g. `warning:3`. */
export const tokenNoticeMarker = (status: TokenExpiryStatus): string =>
  status.daysLeft === null
    ? status.level
    : `${status.level}:${status.daysLeft}`;

/**
 * Decides whether this status deserves a notification right now.
 *
 * Only `warning` and `expired` are worth interrupting someone for, and only
 * when the marker differs from the last one sent — that is what collapses a
 * ten-minute cron into one message per day.
 */
export function shouldNotifyToken(input: {
  status: TokenExpiryStatus;
  lastMarker: string;
}): boolean {
  const { status, lastMarker } = input;
  if (status.level !== "warning" && status.level !== "expired") return false;
  return tokenNoticeMarker(status) !== lastMarker;
}

/** Subject and body for the owner notification, in Spanish. */
export function buildTokenNotice(status: TokenExpiryStatus): {
  title: string;
  content: string;
} {
  const title =
    status.level === "expired"
      ? "PatriaCR: el token de Facebook caducó"
      : "PatriaCR: el token de Facebook está por caducar";
  const accion =
    status.level === "expired"
      ? "El reparto automático a Facebook está detenido hasta que se genere un token nuevo."
      : "Conviene generar el token permanente antes de la fecha para que el reparto no se detenga.";
  return {
    title,
    content: `${status.message} ${accion} Los pasos están en la guía GUIA-REDES.md y el estado se ve en el panel, sección Redes sociales.`,
  };
}

/**
 * Checks the token and notifies the owner if needed. Returns what it did so the
 * cron response can be inspected from the platform's run history.
 */
export async function checkTokenExpiryAndNotify(): Promise<{
  status: TokenExpiryStatus;
  notified: boolean;
}> {
  const expiry = await fetchTokenExpiry();
  const status = describeTokenExpiry({
    expiresAt:
      expiry && expiry.neverExpires === false ? expiry.expiresAt.getTime() : null,
    neverExpires: expiry?.neverExpires === true,
  });

  try {
    const config = await getConfigMap();
    const lastMarker = config[CONFIG_KEYS.socialTokenNotice] ?? "";
    if (!shouldNotifyToken({ status, lastMarker })) {
      return { status, notified: false };
    }
    const notice = buildTokenNotice(status);
    const sent = await notifyOwner(notice);
    if (sent) {
      await setConfigValues({
        [CONFIG_KEYS.socialTokenNotice]: tokenNoticeMarker(status),
      });
    }
    return { status, notified: sent };
  } catch {
    // A warning that fails to send must never break the publishing tick.
    return { status, notified: false };
  }
}
