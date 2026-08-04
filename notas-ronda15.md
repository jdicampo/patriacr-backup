# Ronda 15 — Imagenes reales, captacion y panel

## Pedido del usuario (6 puntos)
1. Cuando la nota menciona a una persona, usar solo imagenes reales libres de esa
   persona. No crear caras que no son las reales. Si no hay foto libre, crear una
   imagen relacionada con la noticia sin caras. Prioridad a la imagen libre.
2. Reembolso de creditos → se dirige a https://help.manus.im (no se procesa aqui).
3. Hay noticias muy relevantes en los medios indicados que el motor no esta tomando.
4. Panel: agregar en cada noticia el enlace de donde se saco, para verificar en persona.
5. Panel: filtro por fecha en el listado de noticias.
6. Panel: CSS similar al dashboard de cloudlearningcenter.lat (solo el panel).

## Modulo de fotos libres — `server/freeImages.ts`
Fuente: API de MediaWiki (es.wikipedia.org y en.wikipedia.org) + Commons para la
licencia. Sin API key. Endpoints usados:
- Busqueda + imagen principal:
  `https://es.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=pageimages&piprop=original&generator=search&gsrsearch=<nombre>&gsrlimit=1`
- Licencia del archivo:
  `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|extmetadata&titles=File:<archivo>`

Detalles que costaron depuracion:
- `formatversion=2` es obligatorio: sin el, `query.pages` es un objeto indexado
  por pageid y el parseo fallaba silenciosamente.
- `origin=*` (CORS) hacia fallar la peticion desde Node; se elimino.
- `pageimages` devuelve la URL con parametros de analitica
  (`?utm_source=...`); hay que cortar en `?` antes de extraer el nombre de archivo.
- La verificacion de identidad se invirtio: el titulo del wiki suele ser mas
  corto que el nombre buscado ("Rodrigo Chaves" vs "Rodrigo Chaves Robles"), asi
  que se exige que todas las palabras del titulo esten en el nombre buscado y que
  coincidan al menos dos.

Licencias aceptadas: CC0, dominio publico, CC BY, CC BY-SA, atribucion.
Se rechaza explicitamente "non-free" y "fair use".

Prueba real contra la API (verificado en sandbox):
| Consulta | Resultado |
| --- | --- |
| Rodrigo Chaves Robles | CC BY-SA 4.0 — Rodrigo Chaves |
| Jose Maria Villalta | Dominio publico |
| Nayib Bukele | CC BY-SA 4.0 |
| Donald Trump | Dominio publico |
| Ariel Robles | CC BY 4.0 |
| Keylor Navas | CC BY-SA 3.0 |
| Claudia Dobles | sin foto libre → imagen de contexto sin rostros |
| Alajuelense | sin foto libre (no es persona) |

## Estado heredado de la Ronda 14
73 notas publicadas, 0 sin `sourceUrl`. La generacion de portadas
(`backfill-images.mts`) se detuvo a proposito en 17/60 al recibir este pedido,
para no seguir creando rostros sinteticos.

## Diagnostico del punto 3 (noticias relevantes que no se toman)

### 3a. Feeds muertos en prioridad
| Feed | Estado |
| --- | --- |
| thehackernews.com | 0 items (feed Blogger caido para nuestro agente) |
| bbc.com /mundo/temas/cvjp23xzr3dt (entretenimiento) | 0 items |
| repretel.com | 20 items pero 0 frescos en 48h (fechas viejas) |
| vozdeguanacaste.com | 20 items, 0 frescos |
| elpais.com, as.com, wsj.com | items sin fecha valida o antiguos → 0 frescos |
| economist.com | 300 items, solo 1-2 frescos |

### 3b. Google News limita a 8 por feed
`MAX_BRIDGED_RESOLUTIONS = 8` recorta crhoy, diarioextra, trivision,
sinart, everardo, hoyeneldeporte a 8 titulares por corrida. Los medios
prioritarios de CR entran con un techo artificial muy bajo.

### 3c. CAUSA PRINCIPAL: el filtro de palabras clave descarta titulares relevantes
`selectForSection` exige `isBestSection` (ninguna otra seccion puntua mas alto).
Cifras reales medidas con ventana de 48h:

| Seccion | Frescos prioridad | Pasan filtro | Descartados |
| --- | --- | --- | --- |
| sucesos | 16 | 4 | 12 |
| nacionales | 38 | 1 | 37 |
| deportes | 14 | 6 | 8 |
| internacionales | 66 | 16 | 50 |
| tecnologia | 57 | 29 | 28 |
| politica | 38 | 7 | 31 |
| entretenimiento | 46 | 4 | 42 |
| negocios | 103 | 0 | 103 |

Ejemplos concretos de titulares relevantes descartados:
- "Gobierno presenta querella contra magistrados y acusa una usurpacion ilegitima"
  (digital506) → nacionales=0, se fue a politica
- "Contraloria advierte posibles cobros improcedentes por 26.074 millones en el AyA"
  (digital506) → nacionales=0
- "Investigan presunta red de policias que alertaba a banda de alias Diablo"
  (digital506) → nacionales=0
- "Misteriosa muerte de pelicanos mantiene en alerta a autoridades en Puntarenas" → nacionales=0
- "Usaron una cabana en Cartago para guardar mas de una tonelada de cocaina" (crhoy)
- "PPSO plantea que los diputados elijan a magistrados sin intervencion de la Corte" (crhoy)
- Negocios: 103 titulares frescos de NYT/FT/Forbes/Reuters y CERO pasaron, porque
  las palabras clave estan en español y esos feeds estan en ingles
  ("Stocks Rally", "U.S. Trade Deficit Dips", "Wall Street", "McDonald's U.S. Sales Slow").

### Correcciones a aplicar
1. Palabras clave en ingles para las secciones alimentadas por feeds en ingles.
2. `nacionales` debe poder reclamar cualquier nota de un medio de CR aunque otra
   seccion puntue mas alto (es la seccion pais, no la sobra).
3. Subir `MAX_BRIDGED_RESOLUTIONS` de 8 a 20.
4. Quitar o reemplazar los feeds muertos.
5. Relajar `isBestSection`: aceptar el item si la seccion puntua y queda cerca del
   maximo, no solo si es estrictamente la mejor.

## Resultado de las correcciones de captacion

Cambio adicional encontrado durante la verificacion: el emparejamiento por
subcadena producia clasificaciones absurdas. La clave de tecnologia `"ia "`
coincidia con "Aust*ria* registra", "rab*ia* paralitica" y "Liber*ia* recibe",
por lo que rabia bovina y un reconocimiento hospitalario puntuaban como
tecnologia y expulsaban a esas notas de su seccion real. Se implemento
`keywordMatches` con limites de palabra explicitos (`\b` no funciona junto a
letras acentuadas).

Comparativa medida con ventana de 48h, solo tier prioridad:

| Seccion | Antes (pasan) | Despues (pasan) |
| --- | --- | --- |
| sucesos | 4 | 5 |
| nacionales | 1 | 74 |
| deportes | 6 | 12 |
| internacionales | 16 | 27 |
| tecnologia | 29 | 49 |
| politica | 7 | 10 |
| entretenimiento | 4 | 19 |
| negocios | 0 | 26 |

Cambios aplicados en `server/newsFeeds.ts`:
1. `MAX_BRIDGED_RESOLUTIONS` 8 → 20.
2. Palabras clave en ingles en las 7 secciones con lista.
3. `keywordMatches` con limites de palabra (elimina falsos positivos).
4. `COSTA_RICA_DOMAINS` + `isCostaRicanOutlet`: `nacionales` reclama toda nota de
   medio tico.
5. `SECTION_SCORE_TOLERANCE = 3` en `isBestSection` (antes exigia maximo estricto).
6. thehackernews.com pasa al puente de Google News; feed de entretenimiento de BBC
   reemplazado por `news/entertainment_and_arts/rss.xml`.

Pruebas: `newsFeeds.test.ts` (26) y `newsroom.scope.test.ts` (3) pasan.

## Puntos 1, 4 y 5 implementados

### Punto 1 - Imagenes
- `server/freeImages.ts`: busca la foto principal del articulo de Wikipedia/Commons
  y solo la acepta si la licencia es reutilizable (dominio publico, CC0, CC BY,
  CC BY-SA). Verificado en vivo: Rodrigo Chaves (CC BY-SA 4.0), Keylor Navas
  (CC BY-SA 3.0), Laura Fernandez (dominio publico), Fabricio Alvarado (CC BY 4.0),
  Kimberly Loaiza (CC BY 3.0), Brandon Flowers (CC BY-SA 4.0).
- `looksLikeSamePerson` corregido: acepta apellidos extra en cualquiera de los dos
  lados ("Rodrigo Chaves" ↔ "Rodrigo Chaves Robles").
- El borrador ahora devuelve `people[]` (nombres reales protagonistas).
- `renderCoverImage` devuelve `CoverImage` con procedencia: primero busca foto libre
  real de esas personas; si no existe, genera imagen de CONTEXTO con prohibicion
  explicita de rostros ("no identifiable people, no faces, no portraits").
- Se guardan `imageSource`, `imageCredit`, `imageLicense`, `imageSourceUrl`.

### Punto 4 - Enlace de origen en el panel
Nueva columna "Fuente original" en `ArticleList.tsx` con el medio, el enlace real
clickeable (abre en pestana nueva) y la URL visible truncada. Si falta enlace se
marca "Sin enlace".

### Punto 5 - Filtro por fecha
Rango desde/hasta sobre `createdAt` mas atajos Hoy / Ayer / Ultimos 7 dias /
Ultimos 30 dias y boton Limpiar. Backend: `listArticlesForAdmin` acepta `from`/`to`
y el procedimiento amplia el dia completo (00:00:00 a 23:59:59.999).

## Punto 6 - Tokens de diseno extraidos de cloudlearningcenter.lat
- Tipografia: Poppins 700/800 para titulos, Inter 400/500/600 para cuerpo
  (Google Fonts: family=Inter:wght@400;500;600;700;800&family=Poppins:wght@400..800).
- Texto base: oklch(0.25 0.04 265) (azul-gris muy oscuro). Fondo: blanco.
- Acento primario: gradiente 90deg de rgb(47,87,239) [azul] a rgb(185,102,231) [violeta].
- Botones: radio 8px, padding 14px 28px, font-weight 600, gradiente azul→violeta.
- Tarjetas: radio 12px, fondo blanco, borde 1px oklch(0.93 0.01 280), padding 20px, sin sombra dura.
- Titulares con palabra destacada en gradiente (bg-clip-text).
Nota: el panel de Patria CR se pasa a este lenguaje (radios suaves, tarjetas con
borde claro, gradiente azul-violeta) SOLO en /dashboard; el sitio publico conserva
su identidad editorial roja/negra.

## Estado final Ronda 15 (imagenes + panel)

### Politica de imagenes (punto 1) - IMPLEMENTADA
- `server/freeImages.ts`: busca foto libre real en Wikipedia ES/EN + Wikimedia Commons.
  - Licencias aceptadas: CC0, PD, CC-BY, CC-BY-SA, Attribution. Rechaza non-free/fair use.
  - `looksLikeSamePerson()`: exige >=2 palabras coincidentes, permite apellidos extra.
  - `describesAHuman()`: lee el primer parrafo del articulo y exige que sea biografia.
    Verificado: SI para Rodrigo Chaves, Keylor Navas, Ariel Robles Barrantes, Nayib Bukele,
    Donald Trump, Jose Maria Villalta, Claudia Dobles Camargo.
    NO para Arabia Saudita, San Rafael de Alajuela, Liga Deportiva Alajuelense, San Antonio de Escazu.
- `renderCoverImage()` orden editorial: (1) foto libre real de la persona -> (2) arte de contexto
  SIN rostros. El prompt prohibe explicitamente "no identifiable people, no faces, no portraits".
- Columnas nuevas en `articles`: imageSource (free-photo|generated), imageCredit, imageLicense, imageSourceUrl.
- Script: `npx tsx scripts/backfill-images.mts [--all]`.

### Panel (puntos 4, 5, 6) - IMPLEMENTADOS
- Columna "Fuente original" en /dashboard/noticias con dominio + URL completa + enlace nueva pestana.
- Filtro por fecha: rango desde/hasta + atajos Hoy / Ayer / Ultimos 7 dias / Ultimos 30 dias.
- Tema visual tipo consola (cloudlearningcenter.lat): Inter + Poppins, gradiente azul-violeta
  (#2563eb -> #7c3aed) en item activo y CTA, tarjetas radio 12px con sombra suave, fondo #f8fafc.
  Clases `.clc-panel`, `.clc-title`, `.clc-cta` en index.css, solo dentro del panel.

### Pruebas
- 128 pruebas verdes antes del cierre; agregadas: newsroom.image (contrato de portada y prompt sin rostros),
  freeImages (validacion de persona), newsFeeds (captacion por palabra completa).
