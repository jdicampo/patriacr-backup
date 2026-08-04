# Ronda 12: noticias desactualizadas

## Reporte del usuario

> «Manus me estas subiendo noticias desactualizadas, por favor verificar que
> las noticias sean actuales y de ultimo momento»

## Causa raíz identificada

El motor de redacción (`server/newsroom.ts`) **nunca lee noticias reales**. El
flujo actual es:

1. `buildUserPrompt()` le pasa a `gpt-5-mini` la fecha de hoy, la sección y la
   franja horaria.
2. Le pide «Redacta N notas distintas y relevantes para esta franja horaria».
3. El modelo redacta lo que recuerda de su entrenamiento.

No hay ninguna llamada a un feed, API de noticias, RSS ni búsqueda web en todo
el archivo. Las únicas dependencias externas son `invokeLLM` y
`generateImage`.

Consecuencias directas:

- Los hechos provienen del corte de entrenamiento del modelo, es decir de meses
  atrás. Por eso las notas se sienten viejas.
- El campo `sourceName` lo **inventa el propio modelo**: se le pide «el dominio
  del medio que reportó los hechos», así que escribe `crhoy.com` o
  `reuters.com` sin haber leído nada de esos medios.
- `factCheck.ts` solo comprueba que ese dominio inventado esté en la lista
  blanca, la longitud del cuerpo y la ausencia de URLs. Es un filtro de forma,
  no de veracidad ni de actualidad. Una nota vieja con `sourceName: nacion.com`
  pasa el filtro sin problema.

## Corrección

Invertir el flujo: primero obtener titulares reales y recientes, después
redactar únicamente a partir de ellos.

1. Nuevo módulo de ingesta que lea RSS/feeds públicos de medios ya presentes en
   `shared/trustedSources.ts`.
2. Descartar todo ítem cuya fecha de publicación exceda una ventana de
   frescura (configurable, por defecto 24 h).
3. Pasar esos titulares al prompt como el ÚNICO material permitido, con
   instrucción explícita de no aportar hechos de memoria.
4. `sourceName` deja de ser inventado: se toma del feed de origen.
5. Si no hay material fresco para una sección, no se publica nada.

## Inventario de feeds verificado (04 ago 2026)

Probados con `curl` y contando ítems reales. Solo entran los que responden 200
con contenido y cuyo dominio ya está en `shared/trustedSources.ts`.

| Feed | Estado | Ítems | Uso |
|---|---|---|---|
| `nacion.com/arc/outboundfeeds/rss` | 200 | 11 | Costa Rica, general |
| `delfino.cr/feed` | 200 | 21 | Costa Rica, general |
| `elmundo.cr/feed` | 200 | 10 | Costa Rica, general |
| `repretel.com/feed` | 200 | 20 | Costa Rica, sucesos |
| `semanariouniversidad.com/feed` | 200 | 10 | Costa Rica, análisis |
| `monumental.co.cr/feed` | 200 | 10 | Costa Rica, general |
| `vozdeguanacaste.com/feed` | 200 | 20 | Costa Rica, regional |
| `qcostarica.com/feed` | 200 | 10 | Costa Rica, inglés |
| `feeds.bbci.co.uk/mundo/rss.xml` | 200 | 34 | Internacional |
| `elpais.com/rss/elpais/portada.xml` | 200 | 21 | Internacional |
| `france24.com/es/rss` | 200 | 23 | Internacional |
| `aa.com.tr/es/rss` | 200 | 30 | Internacional |
| `as.com/rss/futbol/internacional.xml` | 200 | 68 | Deportes |
| `techcrunch.com/feed` | 200 | 20 | Tecnología |
| `hipertextual.com/feed` | 200 | 15 | Tecnología |
| `theverge.com/rss/index.xml` | 200 | 10 | Tecnología |
| `feeds.a.dj.com/rss/RSSMarketsMain.xml` | 200 | 20 | Negocios |
| `cnbc.com/id/100003114/device/rss` | 200 | 30 | Negocios |
| `variety.com/feed` | 200 | 10 | Entretenimiento |
| `hollywoodreporter.com/feed` | 200 | 10 | Entretenimiento |
| `billboard.com/feed` | 200 | 10 | Entretenimiento |

Descartados: `crhoy.com` (404 en todas las rutas de feed), `teletica.com`
(404), `larepublica.net` (404), `observador.cr` (403), `diarioextra.com` (sin
respuesta), `apnews.com` (200 pero sin ítems), `elpais.cr` (sin respuesta).

Frescura confirmada: `delfino.cr` y `nacion.com` devuelven `pubDate` del mismo
día, con la nota más reciente a menos de una hora.

## Clasificación temática

La pertenencia al feed no basta. Un feed general como `nacion.com` mezcla
política, sucesos y fútbol en un solo flujo, así que en la primera prueba un
partido de la Copa Centroamericana terminó en Negocios (su resumen decía
«mercado») y una nota de Beirut cayó en Sucesos.

La solución es puntuar, no solo filtrar:

- Cada sección tiene una lista de palabras clave temáticas.
- Una coincidencia en el titular vale 3 puntos; en el resumen, 1. El titular
  declara de qué trata la nota; el resumen puede solo mencionar algo al pasar.
- Una nota se asigna a la sección donde obtiene el puntaje más alto.
- `nacionales` es la sección comodín: recibe lo costarricense que ninguna
  sección específica reclama.

Resultado tras la corrección: Deportes recibe fútbol, Sucesos recibe hechos
policiales y judiciales, Negocios recibe inflación y recursos empresariales.
Negocios y Entretenimiento quedan con menos ítems (9 y 13), lo cual es correcto:
es el volumen real que esos temas tienen en las últimas 24 horas.

## Verificación de la corrida real (04 ago 2026, 17:54 CST)

Corrida: `nacionales` + `tecnologia`, 1 nota por sección, con autopublicación.
Resultado: `created: 2, published: 2, held: 0, skipped: 0`.

| Nota | Sección | Fuente | Fecha del origen | URL de origen |
|---|---|---|---|---|
| 1230001 | nacionales | nacion.com | 04 ago 17:12 | HTTP 200 verificado |
| 1230002 | tecnologia | techcrunch.com | 04 ago 16:27 | HTTP 200 verificado |

Ambas URLs responden 200 con user-agent de navegador, así que la fuente ya no es
un dominio plausible inventado sino un reporte que existe y se puede abrir. El
desfase entre la fecha del origen y la hora de creación es de 42 y 87 minutos:
es material del mismo día.

La nota de Nacionales trata de cortes eléctricos del ICE programados para el
**miércoles 5 de agosto**, es decir un hecho del día siguiente. Un modelo
redactando de memoria no puede producir eso; solo sale de haber leído el feed.

Contraste con lo anterior: la nota 1200001 (Ronda 10) cita `delfino.cr` pero
tiene `sourcePublishedAt` y `sourceUrl` vacíos, porque el modelo escribió el
dominio sin haber leído nada. Esa es exactamente la diferencia que el usuario
percibió como «noticias desactualizadas».

Incidencia menor: `hipertextual.com` agotó el tiempo de espera en esta corrida
(`[feeds] hipertextual.com failed: This operation was aborted`). No es
bloqueante: la ingesta continúa con los demás feeds de la sección y solo se
reduce el material disponible cuando ese medio no responde.
