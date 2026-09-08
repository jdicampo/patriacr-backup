/**
 * Editorial whitelist of trusted news sources.
 *
 * PatriaCR publishes automated drafts without waiting for human approval, so
 * the gate is the *origin* of the information rather than a second opinion
 * about its content: a draft may only go live when it credits a recognised
 * outlet, an official institution, or a primary corporate/organisational
 * source. Anything crediting an unknown domain — or nothing at all — is held
 * in the review queue for a human.
 *
 * This check is deterministic and instant (no model call), which keeps every
 * automated run fast and predictable.
 */

/** Costa Rican outlets and institutions. */
const COSTA_RICA = [
  // Press
  "nacion.com",
  "crhoy.com",
  "teletica.com",
  "repretel.com",
  "delfino.cr",
  "elmundo.cr",
  "larepublica.net",
  "semanariouniversidad.com",
  "observador.cr",
  "ameliarueda.com",
  "monumental.co.cr",
  "columbia.co.cr",
  "diarioextra.com",
  "elfinancierocr.com",
  "elobservador.cr",
  "crhoy.net",
  // Outlets added at the owner's request as priority sources (Round 13).
  "trivisioncr.com",
  "digital506.com",
  // SINART is Costa Rica's public broadcaster; its digital arm sits on a .com.
  "sinartdigital.com",
  "hoyeneldeportecr.com",
  "ticotimes.net",
  "qcostarica.com",
  "vozdeguanacaste.com",
  "elpais.cr",
  "informa-tico.com",
  "costaricaon.com",
  "ecocatolico.org",
  // State and public institutions (any *.go.cr is also accepted by suffix)
  "presidencia.go.cr",
  "poder-judicial.go.cr",
  "asamblea.go.cr",
  "tse.go.cr",
  "bccr.fi.cr",
  "ccss.sa.cr",
  "ice.go.cr",
  "aya.go.cr",
  "imn.ac.cr",
  "ovsicori.una.ac.cr",
  "ucr.ac.cr",
  "una.ac.cr",
  "tec.ac.cr",
  "uned.ac.cr",
  "cne.go.cr",
  "inec.cr",
  "procomer.com",
  "bancobcr.com",
  "bncr.fi.cr",
  "sinac.go.cr",
  "recope.com",
  "aresep.go.cr",
  "fuerzapublica.go.cr",
  "oij.go.cr",
  "bomberos.go.cr",
  "cruzroja.or.cr",
];

/** International wires, newspapers and broadcasters. */
const INTERNATIONAL = [
  "reuters.com",
  "apnews.com",
  "afp.com",
  "efe.com",
  // Anadolu Ajansı: Turkish state news agency. Included because it publishes one
  // of the few Spanish-language wire feeds with reliable per-item timestamps.
  "aa.com.tr",
  "bloomberg.com",
  "ft.com",
  "wsj.com",
  "nytimes.com",
  "washingtonpost.com",
  "theguardian.com",
  "bbc.com",
  "bbc.co.uk",
  "cnn.com",
  "cnnespanol.cnn.com",
  "npr.org",
  "axios.com",
  "politico.com",
  "economist.com",
  "elpais.com",
  "elmundo.es",
  "abc.es",
  "lavanguardia.com",
  "clarin.com",
  "lanacion.com.ar",
  "eluniversal.com.mx",
  "milenio.com",
  "eltiempo.com",
  "elespectador.com",
  "emol.com",
  "latercera.com",
  "prensalibre.com",
  "laprensa.hn",
  "elfaro.net",
  "laprensa.com.ni",
  "prensa.com",
  "dw.com",
  "france24.com",
  "rfi.fr",
  "aljazeera.com",
  "cbsnews.com",
  "nbcnews.com",
  "abcnews.go.com",
  "cnbc.com",
  "forbes.com",
  "foxnews.com",
  "time.com",
  "theatlantic.com",
  "apnews.org",
  "univision.com",
  "telemundo.com",
  "infobae.com",
  "swissinfo.ch",
];

/** Multilateral bodies and official international institutions. */
const INSTITUTIONAL = [
  "un.org",
  "who.int",
  "paho.org",
  "imf.org",
  "worldbank.org",
  "iadb.org",
  "oecd.org",
  "cepal.org",
  "wto.org",
  "opec.org",
  "iea.org",
  "europa.eu",
  "ec.europa.eu",
  "sica.int",
  "oas.org",
  "unesco.org",
  "unicef.org",
  "fao.org",
  "ilo.org",
  "nasa.gov",
  "noaa.gov",
  "usgs.gov",
  "cdc.gov",
  "fda.gov",
  "federalreserve.gov",
  "treasury.gov",
  "whitehouse.gov",
  "state.gov",
  "ecb.europa.eu",
];

/** Sports federations, leagues and specialised sports press. */
const SPORTS = [
  "fifa.com",
  "concacaf.com",
  "conmebol.com",
  "olympics.com",
  "uefa.com",
  "unafut.com",
  "fedefutbol.com",
  "espn.com",
  "espndeportes.espn.com",
  "marca.com",
  "as.com",
  "mundodeportivo.com",
  "sport.es",
  "theathletic.com",
  "skysports.com",
  "goal.com",
  "everardoherrera.com",
  "futbolcentroamerica.com",
  "mlssoccer.com",
  "nba.com",
  "mlb.com",
  "nfl.com",
];

/** Technology press and primary corporate/research sources. */
const TECHNOLOGY = [
  "techcrunch.com",
  "theverge.com",
  // Spanish-language technology outlet with a working, well-dated RSS feed.
  "hipertextual.com",
  "arstechnica.com",
  "wired.com",
  "engadget.com",
  "zdnet.com",
  "pcmag.com",
  // The Hacker News: cybersecurity trade press, requested as a priority source.
  "thehackernews.com",
  "tomshardware.com",
  "techradar.com",
  "anandtech.com",
  "nature.com",
  "science.org",
  "sciencedirect.com",
  "arxiv.org",
  "ieee.org",
  "openai.com",
  "anthropic.com",
  "openrouter.ai",
  "deepmind.google",
  "blog.google",
  "google.com",
  "blogs.microsoft.com",
  "microsoft.com",
  "apple.com",
  "meta.com",
  "about.fb.com",
  "aws.amazon.com",
  "nvidia.com",
  "blogs.nvidia.com",
  "intel.com",
  "amd.com",
  "ibm.com",
  "mit.edu",
  "stanford.edu",
  "harvard.edu",
];

/** Business, markets and entertainment trade press. */
const BUSINESS_AND_CULTURE = [
  "investing.com",
  "marketwatch.com",
  "barrons.com",
  "morningstar.com",
  "spglobal.com",
  "moodys.com",
  "fitchratings.com",
  "businesswire.com",
  "prnewswire.com",
  "variety.com",
  "hollywoodreporter.com",
  "deadline.com",
  "billboard.com",
  "rollingstone.com",
  "pitchfork.com",
  "ew.com",
  "eticket.cr",
  "imdb.com",
];

/**
 * Domain suffixes that are trusted wholesale because they identify official
 * government, public-university or multilateral sites.
 */
export const TRUSTED_SUFFIXES = [
  ".go.cr",
  ".ac.cr",
  ".fi.cr",
  ".sa.cr",
  ".or.cr",
  ".gob.mx",
  ".gob.es",
  ".gov",
  ".gov.uk",
  ".int",
  ".edu",
];

/** Full whitelist, de-duplicated and sorted for stable display. */
export const TRUSTED_SOURCES: readonly string[] = Array.from(
  new Set([
    ...COSTA_RICA,
    ...INTERNATIONAL,
    ...INSTITUTIONAL,
    ...SPORTS,
    ...TECHNOLOGY,
    ...BUSINESS_AND_CULTURE,
  ])
).sort();

const TRUSTED_SET = new Set(TRUSTED_SOURCES);

/**
 * True when a normalised domain belongs to the trusted whitelist, either by
 * exact match, by trusted suffix, or as a subdomain of a whitelisted domain
 * (`elpais.com` covers `verne.elpais.com`).
 */
export const isTrustedSource = (domain: string | null | undefined): boolean => {
  if (!domain) return false;
  const value = domain.trim().toLowerCase();
  if (!value) return false;
  if (TRUSTED_SET.has(value)) return true;
  if (TRUSTED_SUFFIXES.some(suffix => value.endsWith(suffix))) return true;
  return TRUSTED_SOURCES.some(trusted => value.endsWith(`.${trusted}`));
};

/** Human-readable count, used in the dashboard copy. */
export const TRUSTED_SOURCE_COUNT = TRUSTED_SOURCES.length;
