/**
 * Token expiry reporting for the social panel.
 *
 * Meta hands out short-lived Page tokens by default. When one dies, scheduled
 * posts fail silently from the newsroom's point of view, so the panel needs a
 * countdown that turns loud *before* the deadline — the owner asked for five
 * days of warning, which is enough time to walk through the exchange flow in
 * Meta's app dashboard without rushing.
 *
 * This module is intentionally pure and shared: the server computes the status
 * for notifications, the client renders the same status, and both agree because
 * they run the same function.
 */

/** Days of warning before expiry, as requested by the newsroom owner. */
export const TOKEN_WARNING_DAYS = 5;

export type TokenExpiryLevel =
  /** Meta reports the token never expires — the desired end state. */
  | "permanent"
  /** Expiry is known and further away than the warning window. */
  | "ok"
  /** Expiry lands inside the warning window: act now. */
  | "warning"
  /** Already past the deadline; Facebook publishing is broken. */
  | "expired"
  /** No credentials, or Meta did not answer — cannot say anything. */
  | "unknown";

export type TokenExpiryStatus = {
  level: TokenExpiryLevel;
  /** Whole days left, floored; negative once expired. Null when unknown. */
  daysLeft: number | null;
  /** Expiry instant as a UTC millisecond timestamp, when known. */
  expiresAt: number | null;
  /** Editor-facing sentence in Spanish, ready to render. */
  message: string;
};

const MS_PER_DAY = 86_400_000;

const formatDate = (timestamp: number): string =>
  new Date(timestamp).toLocaleDateString("es-CR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Costa_Rica",
  });

/**
 * Turns a raw expiry timestamp into a level, a day count and a sentence.
 *
 * `expiresAt === null` means two different things depending on `neverExpires`:
 * a permanent token (good) or an unknown state (no answer from Meta), so both
 * are passed explicitly instead of being inferred.
 */
export function describeTokenExpiry(input: {
  expiresAt: number | null;
  neverExpires?: boolean;
  now?: number;
}): TokenExpiryStatus {
  const now = input.now ?? Date.now();

  if (input.neverExpires) {
    return {
      level: "permanent",
      daysLeft: null,
      expiresAt: null,
      message: "El token de la Página no caduca.",
    };
  }

  if (input.expiresAt === null || !Number.isFinite(input.expiresAt)) {
    return {
      level: "unknown",
      daysLeft: null,
      expiresAt: null,
      message: "No se pudo consultar el vencimiento del token.",
    };
  }

  const remainingMs = input.expiresAt - now;
  const daysLeft = Math.floor(remainingMs / MS_PER_DAY);
  const fecha = formatDate(input.expiresAt);

  if (remainingMs <= 0) {
    return {
      level: "expired",
      daysLeft,
      expiresAt: input.expiresAt,
      message: `El token de la Página caducó el ${fecha}. Hay que generar uno nuevo para que se publique en Facebook.`,
    };
  }

  if (daysLeft <= TOKEN_WARNING_DAYS) {
    const plazo =
      daysLeft <= 0
        ? "hoy mismo"
        : daysLeft === 1
          ? "en 1 día"
          : `en ${daysLeft} días`;
    return {
      level: "warning",
      daysLeft,
      expiresAt: input.expiresAt,
      message: `El token de la Página caduca ${plazo} (${fecha}). Conviene generar el token permanente antes de esa fecha.`,
    };
  }

  return {
    level: "ok",
    daysLeft,
    expiresAt: input.expiresAt,
    message: `El token de la Página caduca el ${fecha} (faltan ${daysLeft} días).`,
  };
}

/** True when the panel should shout instead of merely informing. */
export const tokenNeedsAttention = (level: TokenExpiryLevel): boolean =>
  level === "warning" || level === "expired";
