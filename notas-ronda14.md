# Ronda 14 — Eliminacion del contenido sin origen real

## Decision del usuario
"No invente noticias, solo usa noticias reales de los medios que te pase, elimina las q no son reales."
Se descarta la idea previa de conservar las notas y corregirles la fecha.

## Purga ejecutada
- Script: `scripts/purge-unsourced.mts` (soporta `--dry-run`).
- Eliminadas **95 notas** sin `sourceUrl` (contenido escrito de memoria por el modelo).
- Respaldo JSON guardado por el script antes de borrar.
- Medios a los que se atribuyo texto que nunca publicaron: teletica.com (9), apnews.com (7),
  crhoy.com (6), asamblea.go.cr (5), mas ministerios y Archivo Nacional.
- Caso reportado por el usuario: id 1290002 "Kenyel Mitchel regresa a Alajuelense",
  seccion Deportes, `sourceUrl` NULL, `sourceName` "crhoy.com" inventado por el modelo.

## Blindaje del motor
- `server/factCheck.ts`: `sourceUrl` ahora es obligatorio para notas automaticas.
  Se valida que sea URL http(s) absoluta y que su hostname este en la lista blanca.
  Las notas escritas por un editor humano quedan exentas via `authoredByEditor`.
- `server/newsroom.ts`: descarta el borrador si el item citado no tiene enlace;
  `sourceUrl` se guarda siempre desde el item ingerido, nunca del modelo.
- Pruebas: 121 pasando. Nueva suite `server/factCheck.origin.test.ts` (7 casos),
  incluye la regresion explicita del caso Kenyel Mitchel.

## Repoblado — hallazgo importante
El script `scripts/repopulate.mts` corre `runNewsroom` en tandas. La primera tanda
se corto por el limite de tiempo del shell (900s), pero alcanzo a crear notas.

Estado tras la tanda: 21 publicadas + 2 pendientes. **De esas, 9 quedaron sin
`sourceUrl`**, creadas entre 18:25 y 18:33.

Causa: las corridas de `automationRuns` 330001 (midday, 12 creadas) y las
anteriores usaron el codigo viejo, que aun estaba cargado en el proceso del dev
server. Las notas sin enlace provienen de esas corridas, no del script nuevo.
`manus-config schedule status` devuelve `{}` (sin crons registrados en sesion),
asi que las corridas vienen del heartbeat del proyecto desplegado.

Resuelto: una segunda pasada de `purge-unsourced.mts --apply` elimino esas notas
residuales (8 al momento de correr: negocios 3, entretenimiento 3, politica 2),
con respaldo en `backups/unsourced-articles-2026-08-04.json`. Medios a los que se
les habia atribuido texto que no publicaron: mopt.go.cr, bis.gov,
actualidadtributaria.com, reuters.com, ifc.org, archivonacional.go.cr,
crhoy.com, mcj.go.cr. Luego se reinicio el dev server para descargar de memoria
el codigo viejo.

## Repoblado con el motor blindado
Tres tandas de `repopulate.mts --per-section 3 --no-images` sobre las 8 secciones.
Resultado: 58 notas nuevas, 0 retenidas, todas con enlace de origen tomado del
item ingerido del feed.

Estado final: **73 notas publicadas, 0 sin `sourceUrl`**.

Distribucion por seccion: nacionales 13, internacionales 12, tecnologia 11,
negocios 9, entretenimiento 8, politica 7, sucesos 7, deportes 6.

Los enlaces apuntan a articulos reales de los medios pedidos por el usuario:
bbc.com/mundo, pcmag.com, thehackernews.com, reuters.com, digital506.com,
crhoy.com, diarioextra.com, nacion.com, elmundo.cr, billboard.com, variety.com,
hollywoodreporter.com.

Deportes rinde poco (1 nota por tanda) porque everardoherrera.com y
hoyeneldeportecr.com no exponen RSS directo y dependen del resolutor de Google
News, que devuelve pocos titulares dentro de la ventana de frescura. Es el
comportamiento correcto: preferimos una seccion corta a rellenarla con invento.

## Imagenes
`scripts/backfill-images.mts` genera las portadas faltantes de forma secuencial
(60 notas quedaron sin imagen tras repoblar con `--no-images`).

## Pruebas
121 pasando en 14 archivos.
