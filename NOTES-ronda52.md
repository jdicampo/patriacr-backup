# Ronda 52 — dos notas de Tecnología (estado)

## Notas creadas (pending, sin publicar)
- id 11970001 / #578 — "Lazarus explota un día cero de Windows..." — thehackernews.com — 8011 chars
- id 12000001 / #579 — "Paquetes maliciosos de LiteLLM en PyPI..." — thehackernews.com — 8271 chars

Se borró un primer intento (#578/#579 anteriores) porque salieron de un párrafo.

## Hallazgos verificados con curl
- reuters.com artículo -> HTTP 401; pcmag.com artículo -> HTTP 403 (no se pueden leer)
- thehackernews.com -> 200; feed nativo https://feeds.feedburner.com/TheHackersNews devuelve 50 items
- El puente de Google News para thehackernews.com devolvía 1 item/día y enlaces ilegibles
- Artículos de THN leen entre 5.750 y 7.900 caracteres

## Cambios hechos en el código
- server/newsFeeds.ts: THN pasa a feed nativo; nuevos `isUnreadableOutlet`,
  `isCommercialItem`, `rankItems`; `selectForSection` descarta piezas comerciales
  y ordena legible primero
- server/openaiEditorial.ts: la guarda de nombres ahora dice qué término detectó

## Pendiente inmediato
El post de redes se rechaza de forma intermitente: unas veces por no llevar la
línea exacta de la llamada, otras por el conteo de etiquetas. Hay que hacer la
guarda tolerante al formato razonable (o normalizar el post) sin perder el
requisito del editor: la línea "Ver la nota en el siguiente link:" antes de las
etiquetas.

## Scripts de apoyo (borrar al cerrar)
scripts/tech-round.mts, tech-polish.mts, probe-tech.mts, probe-feed.mts,
probe-thn.mts, probe-thn2.mts, probe-tier.mts, dbg-names.mts, dbg-guard.mts
