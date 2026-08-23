export type ExchangeRate = {
  buy: number;
  sell: number;
  source: "bccr" | "replica" | "fallback";
  updatedAt: number;
};

const BCCR_HOME_URL = "https://www.bccr.fi.cr/SitePages/Inicio.aspx";
const BCCR_REPLICA_URL = "https://apis.gometa.org/tdc/tdc.json";
const CACHE_MS = 60 * 60 * 1000;
const FALLBACK_RATE = { buy: 446.12, sell: 451.89 };

let cached: ExchangeRate | null = null;

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      headers: { "User-Agent": "PatriaCR-ExchangeRate/1.0" },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

const toCrcNumber = (value: string): number | null => {
  const normalised = value
    .replace(/\s/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const parsed = Number(normalised);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

/**
 * Extracts the reference purchase and sale rate from the BCCR's public home
 * page. The expressions tolerate the site's currency symbol and whitespace
 * variations while deliberately requiring both values before accepting a result.
 */
export const parseBccrExchangeRate = (
  html: string
): Pick<ExchangeRate, "buy" | "sell"> | null => {
  const text = html
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ");
  const buyMatch = text.match(
    /Compra\s*(?:USD)?\s*(?:₡|CRC)?\s*([0-9]{3}(?:[.,][0-9]{2})?)/i
  );
  const sellMatch = text.match(
    /Venta\s*(?:USD)?\s*(?:₡|CRC)?\s*([0-9]{3}(?:[.,][0-9]{2})?)/i
  );
  const buy = buyMatch?.[1] ? toCrcNumber(buyMatch[1]) : null;
  const sell = sellMatch?.[1] ? toCrcNumber(sellMatch[1]) : null;
  return buy !== null && sell !== null ? { buy, sell } : null;
};

const parseBccrReplica = (
  payload: unknown
): Pick<ExchangeRate, "buy" | "sell"> | null => {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as { compra?: unknown; venta?: unknown };
  const buy = typeof value.compra === "number" ? value.compra : null;
  const sell = typeof value.venta === "number" ? value.venta : null;
  return buy && sell && Number.isFinite(buy) && Number.isFinite(sell)
    ? { buy, sell }
    : null;
};

export async function getBccrExchangeRate(): Promise<ExchangeRate> {
  const now = Date.now();
  if (cached && now - cached.updatedAt < CACHE_MS) return cached;

  // The BCCR site can time out from some hosting networks. This compact public
  // mirror republishes the BCCR reference every business day and lets the header
  // answer promptly; the official source remains the secondary direct path.
  try {
    const response = await fetchWithTimeout(BCCR_REPLICA_URL, 5_000);
    const parsed = response.ok ? parseBccrReplica(await response.json()) : null;
    if (parsed) {
      cached = { ...parsed, source: "replica", updatedAt: now };
      return cached;
    }
  } catch {
    // Continue with the BCCR primary page below.
  }

  try {
    const response = await fetchWithTimeout(BCCR_HOME_URL, 5_000);
    const parsed = response.ok ? parseBccrExchangeRate(await response.text()) : null;
    if (parsed) {
      cached = { ...parsed, source: "bccr", updatedAt: now };
      return cached;
    }
  } catch {
    // A temporary BCCR outage must not remove the exchange-rate area from the
    // header. The last known rate stays available below.
  }

  return cached ?? { ...FALLBACK_RATE, source: "fallback", updatedAt: now };
}
