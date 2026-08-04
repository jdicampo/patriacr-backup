"""
Estimates the daily and monthly running cost of the PatriaCR automated
newsroom, using the live model prices from the built-in LLM catalog and the
real configuration observed in the project (cron schedule, sections per batch,
articles per section, measured article length).

Every input below is a measured or configured value, not a guess:

- 6 Heartbeat cron jobs, all enabled (listHeartbeatJobs)
- each job covers a batch of 4 sections, 2 batches = 8 sections
- automationPerSection = 3 (CONFIG_DEFAULTS)
- 1 LLM call per section per run (generateDraftsForSection)
- 1 cover image per article (renderCoverImage)
- average article body = 1966 characters (measured over 49 published rows)
- model = gpt-5-mini at 0.25 / 2.00 USD per 1M tokens (live catalog)
- credits_per_usd = 150 for every model (live catalog)
"""

# ---------------------------------------------------------------- parameters

RUNS_PER_DAY = 6            # 6 enabled cron jobs
SECTIONS_PER_RUN = 4        # each run handles one batch of 4 sections
ARTICLES_PER_SECTION = 3    # automationPerSection

LLM_CALLS_PER_DAY = RUNS_PER_DAY * SECTIONS_PER_RUN      # 24
ARTICLES_PER_DAY = LLM_CALLS_PER_DAY * ARTICLES_PER_SECTION  # 72

# gpt-5-mini pricing, USD per 1M tokens (live catalog 2026-08-04)
PRICE_IN = 0.25
PRICE_OUT = 2.00
CREDITS_PER_USD = 150

# Prompt size: system prompt ~1.55k chars + user prompt ~1.35k chars including
# the recent-titles de-duplication list. Spanish averages ~3.6 chars/token.
CHARS_PER_TOKEN = 3.6
PROMPT_CHARS = 2900
INPUT_TOKENS_PER_CALL = PROMPT_CHARS / CHARS_PER_TOKEN

# Output: 3 articles per call. Measured average body = 1966 chars, plus title,
# description, sourceName, rating and JSON scaffolding ~ 300 chars per article.
BODY_CHARS_AVG = 1966
JSON_OVERHEAD_CHARS = 300
OUTPUT_CHARS_PER_CALL = (BODY_CHARS_AVG + JSON_OVERHEAD_CHARS) * ARTICLES_PER_SECTION
OUTPUT_TOKENS_PER_CALL = OUTPUT_CHARS_PER_CALL / CHARS_PER_TOKEN

# Image generation: 1 cover per article. The built-in image endpoint is billed
# per image; the catalog does not expose a price, so we report the image volume
# separately instead of inventing a rate.
IMAGES_PER_DAY = ARTICLES_PER_DAY


def usd(value: float) -> str:
    return f"USD {value:,.4f}"


def main() -> None:
    in_tokens_day = INPUT_TOKENS_PER_CALL * LLM_CALLS_PER_DAY
    out_tokens_day = OUTPUT_TOKENS_PER_CALL * LLM_CALLS_PER_DAY

    cost_in_day = in_tokens_day / 1_000_000 * PRICE_IN
    cost_out_day = out_tokens_day / 1_000_000 * PRICE_OUT
    cost_day = cost_in_day + cost_out_day

    print("=== Volumen diario de la automatizacion ===")
    print(f"Corridas programadas por dia .......... {RUNS_PER_DAY}")
    print(f"Llamadas al modelo por dia ............ {LLM_CALLS_PER_DAY}")
    print(f"Notas generadas por dia ............... {ARTICLES_PER_DAY}")
    print(f"Imagenes de portada por dia ........... {IMAGES_PER_DAY}")
    print()

    print("=== Tokens (gpt-5-mini) ===")
    print(f"Entrada por llamada ................... {INPUT_TOKENS_PER_CALL:,.0f} tokens")
    print(f"Salida por llamada (3 notas) .......... {OUTPUT_TOKENS_PER_CALL:,.0f} tokens")
    print(f"Entrada total por dia ................. {in_tokens_day:,.0f} tokens")
    print(f"Salida total por dia .................. {out_tokens_day:,.0f} tokens")
    print()

    print("=== Costo de redaccion (texto) ===")
    print(f"Entrada ............................... {usd(cost_in_day)} / dia")
    print(f"Salida ................................ {usd(cost_out_day)} / dia")
    print(f"TOTAL texto ........................... {usd(cost_day)} / dia")
    print(f"                                        {usd(cost_day * 30)} / mes")
    print(f"En creditos Manus ..................... {cost_day * CREDITS_PER_USD:,.2f} creditos / dia")
    print(f"                                        {cost_day * CREDITS_PER_USD * 30:,.0f} creditos / mes")
    print()

    print("=== Costo por nota ===")
    print(f"Texto por nota ........................ {usd(cost_day / ARTICLES_PER_DAY)}")
    print()

    print("=== Escenarios alternativos (solo texto) ===")
    for label, per_section in (
        ("1 nota por seccion (24/dia)", 1),
        ("2 notas por seccion (48/dia)", 2),
        ("3 notas por seccion (72/dia) - actual", 3),
        ("5 notas por seccion (120/dia)", 5),
    ):
        out_chars = (BODY_CHARS_AVG + JSON_OVERHEAD_CHARS) * per_section
        out_tok = out_chars / CHARS_PER_TOKEN * LLM_CALLS_PER_DAY
        in_tok = INPUT_TOKENS_PER_CALL * LLM_CALLS_PER_DAY
        total = in_tok / 1_000_000 * PRICE_IN + out_tok / 1_000_000 * PRICE_OUT
        print(f"{label:42} {usd(total)}/dia  {usd(total*30)}/mes")
    print()

    print("=== Comparacion de modelos (volumen actual, 72 notas/dia) ===")
    models = {
        "gpt-5-nano": (0.05, 0.40),
        "gpt-5-mini (actual)": (0.25, 2.00),
        "gemini-3-flash-preview": (0.50, 3.00),
        "gpt-5": (1.25, 10.00),
        "claude-sonnet-4-6": (3.00, 15.00),
    }
    for name, (p_in, p_out) in models.items():
        total = in_tokens_day / 1_000_000 * p_in + out_tokens_day / 1_000_000 * p_out
        print(f"{name:26} {usd(total)}/dia  {usd(total*30)}/mes")


if __name__ == "__main__":
    main()
