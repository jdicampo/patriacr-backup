# Ronda 13: fuentes prioritarias del usuario

## Decisión del usuario (04 ago 2026)

1. NO despublicar las 74 notas sin origen verificable: corregirles la fecha de
   publicación a la real del hecho.
2. Agregar 74 notas nuevas.
3. De aquí en adelante tomar noticias **principalmente** de una lista de medios
   prioritarios por sección; si no hay material nuevo y relevante, recurrir a
   otras fuentes confiables.

## Lista prioritaria solicitada

| Sección | Medios pedidos |
|---|---|
| Tecnología | reuters.com/technology, pcmag.com, thehackernews.com |
| Internacionales | foxnews.com, reuters.com, bbc.com/news/world, bbc.com/mundo |
| Nacionales y política | presidencia.go.cr, trivisioncr.com, digital506.com, sinartdigital.com, diarioextra.com |
| Sucesos | crhoy.com, diarioextra.com |
| Negocios | nytimes.com/business, ft.com, economist.com, reuters.com/business, forbes.com |
| Deportes | everardoherrera.com, crhoy.com/deportes, hoyeneldeportecr.com, diarioextra.com/deportes |
| Entretenimiento | ew.com, billboard.com (español), bbc.com/mundo (cultura) |

## Verificación de feeds (04 ago 2026, probado con curl uno por uno)

### Con RSS propio y funcionando

| Feed | Ítems | Frescura | Sección |
|---|---|---|---|
| `thehackernews.com/feeds/posts/default` | 50 | 04 ago 22:57 +0530 | Tecnología |
| `moxie.foxnews.com/google-publisher/world.xml` | 25 | 04 ago 10:44 -0400 | Internacionales |
| `moxie.foxnews.com/google-publisher/latest.xml` | 25 | mismo día | Internacionales |
| `feeds.bbci.co.uk/news/world/rss.xml` | 32 | 04 ago 17:26 GMT | Internacionales |
| `feeds.bbci.co.uk/mundo/rss.xml` | 34 | mismo día | Internacionales |
| `digital506.com/feed/` | 10 | 04 ago 12:27 GMT | Nacionales |
| `rss.nytimes.com/services/xml/rss/nyt/Business.xml` | 50 | 04 ago 17:49 GMT | Negocios |
| `ft.com/rss/home` | 10 | 04 ago 17:37 GMT | Negocios |
| `economist.com/business/rss.xml` | alto | mismo día | Negocios |
| `economist.com/finance-and-economics/rss.xml` | alto | mismo día | Negocios |
| `forbes.com/business/feed/` | 25 | 04 ago 13:20 -0400 | Negocios |
| `forbes.com/innovation/feed/` | 25 | mismo día | Tecnología |
| `billboard.com/feed/` | 10 | 04 ago 17:55 GMT | Entretenimiento |
| `feeds.bbci.co.uk/mundo/temas/cvjp23xzr3dt/rss.xml` | 34 | 04 ago 13:52 GMT | Entretenimiento |

Nota: la ruta que el usuario dio como `bbc.com/mundo/topics/cvjp23xzr3dt` no
expone RSS en ese dominio (404), pero sí en `feeds.bbci.co.uk/mundo/temas/...`.

### Sin RSS propio utilizable

| Medio | Diagnóstico |
|---|---|
| `pcmag.com` | El feed existe (200, 100 ítems) pero está detrás de Cloudflare: el segundo acceso devuelve el reto «Just a moment...» en lugar del XML. No es fiable para uso automatizado. |
| `reuters.com` | Todas las rutas de RSS responden 404 o 401. Reuters retiró sus feeds públicos. |
| `presidencia.go.cr` | 404 en `/feed/`, `/rss`, `/noticias/feed/`, `/comunicados/feed/` y en la API REST de WordPress. Sin indexación en Google News. |
| `trivisioncr.com` | 403 en `/feed/`; `/rss` responde 200 pero sin ítems. |
| `sinartdigital.com` | 404 en todas las rutas de feed. |
| `diarioextra.com` | 403 en todas las rutas, incluso con user-agent de navegador. |
| `crhoy.com` | 404 en `/feed/` (ya se sabía desde la Ronda 12). |
| `everardoherrera.com` | 404 en `/feed/`. |
| `hoyeneldeportecr.com` | Sin respuesta. |
| `ew.com` | 403 en `/feed/`. |

## Solución para los medios sin RSS: Google News RSS + resolución de URL

Google News publica un feed por consulta que sí funciona:
`news.google.com/rss/search?q=when:1d+site:<dominio>&hl=es-419&gl=CR&ceid=CR:es-419`

Resultados medidos (ventana de 2 días):

| Dominio | Ítems | Ítem más reciente |
|---|---|---|
| `crhoy.com` | 100 | 04 ago 12:34 GMT |
| `diarioextra.com` | 100 | mezcla items viejos (uno de mar 2025) |
| `everardoherrera.com` | 100 | 03 ago 00:05 GMT |
| `sinartdigital.com` | 83 | 03 ago 16:00 GMT |
| `trivisioncr.com` | 4 | 03 ago 16:04 GMT |
| `hoyeneldeportecr.com` | 2 | 04 ago 04:52 GMT |
| `reuters.com` (en-US) | 100 | 04 ago 17:01 GMT |
| `ew.com` (en-US) | 85 | 04 ago 18:00 GMT |
| `economist.com` (en-US) | 100 | 04 ago 11:13 GMT |
| `presidencia.go.cr` | 0 | no indexado |

Detalle importante: el `<link>` del feed de Google News apunta a
`news.google.com/rss/articles/<id>`, no al medio. Ese id **sí se puede resolver**
a la URL original mediante el endpoint interno `batchexecute`:

1. `GET news.google.com/rss/articles/<id>` → extraer `data-n-a-sg` (firma) y
   `data-n-a-ts` (timestamp) del HTML.
2. `POST news.google.com/_/DotsSplashUi/data/batchexecute` con `f.req` armado con
   `garturlreq`, el id, el timestamp y la firma.
3. La respuesta contiene `["garturlres","<url real>"]`.

Verificado en la práctica: el id de un ítem de CR Hoy resolvió a
`https://crhoy.com/entretenimiento/keyla-volvio-con-carlos-hernandez-...` que
responde **HTTP 200**. También resolvió correctamente para `reuters.com`.

Advertencias sobre este resolvedor:
- `diarioextra.com` y `everardoherrera.com` resolvieron a URLs genéricas
  (`/vote/`, `/index.php?view`), es decir la resolución no siempre da la nota
  exacta. Hay que descartar el ítem cuando la URL resuelta no tiene ruta de
  artículo.
- Es un endpoint no documentado: puede cambiar sin aviso. La ingesta debe tratar
  el fallo como «este ítem no entra», nunca como error de la corrida.
- `presidencia.go.cr` queda fuera por ahora: sin RSS y sin indexación en Google
  News, la única vía sería raspar el HTML del sitio.

## Implementación: dos niveles de fuentes

- `PRIORITY_FEED_SOURCES` (24 feeds): los medios que pidió el usuario.
- `BACKUP_FEED_SOURCES`: los medios de la Ronda 12 (Nación, Delfino, El Mundo,
  TechCrunch, Hipertextual, Anadolu, etc.).
- `collectFreshItems` lee primero el nivel prioritario. Si consigue 4 o más
  piezas frescas y pertinentes (`PRIORITY_SUFFICIENCY_THRESHOLD`), no consulta el
  respaldo. Si consigue menos, mezcla ambos niveles dejando las prioritarias
  adelante aunque sean algo más antiguas.
- `server/googleNews.ts` encapsula el puente: construcción del feed, resolución
  de URL, `looksLikeArticleUrl` para descartar portadas y rutas genéricas, y
  `stripOutletSuffix` para quitar el « - Medio» que Google añade al titular.
  Máximo 8 resoluciones por feed para acotar el costo de cada corrida.

## Verificación de la sonda real (04 ago 2026)

Las ocho secciones obtuvieron material fresco. Ninguna quedó sin feed prioritario
(`sectionsWithoutPriorityFeeds()` devuelve lista vacía).

| Sección | Prio/Backup | Ítems | Ejemplo obtenido |
|---|---|---|---|
| sucesos | 2/5 | 6 | CR Hoy 0.7h: tonelada de cocaína en Cartago |
| nacionales | 5/8 | 6 | Digital506 7.2h + Nación + Delfino |
| política | 5/5 | 6 | Digital506 7.0h: querella contra magistrados |
| deportes | 4/4 | 4 | Everardo Herrera, cuatro piezas de 1.1h a 2.3h |
| internacionales | 4/4 | 6 | BBC Mundo 2.9h, Fox News 7.8h |
| tecnología | 4/4 | 6 | PCMag 0.2h (resuelto vía Google News), Reuters 0.8h |
| entretenimiento | 4/4 | 5 | EW 0.2h, CR Hoy 0.7h, Billboard 1.3h |
| negocios | 7/8 | 6 | mezcló con respaldo: Nación y El Mundo |

Fallos tolerados en esa corrida: `hoyeneldeportecr.com` y algunas resoluciones de
Reuters abortaron por tiempo de espera; el sistema siguió con el resto, que es el
comportamiento buscado.

Observación para vigilar: la puntuación temática mandó una nota de
entretenimiento de CR Hoy («dieta extrema») a la sección de política. Conviene
revisar los pesos de palabras clave en una ronda posterior.
