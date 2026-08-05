# Ronda 27 — dos fallas reportadas en notas publicadas

## Caso A — foto de persona equivocada

Nota 218 (`id 3300003`, política): *Magistrado Cruz: "No he sabido que los
jueces den un golpe de Estado…"*.

- `imageSource`: `free-photo`
- `imageUrl`: `.../commons/c/c6/Fernando_Cruz_(WX3zYStkp74)_(cropped).png`
- `imageCredit`: "Foto: YES Network / Wikimedia Commons (CC BY 4.0)"
- `imagePrompt` pedía explícitamente **fachada de la Sala IV, sin personas**.

Diagnóstico: el buscador de fotos libres ignoró el prompt de contexto y buscó
por el nombre propio de la nota ("Fernando Cruz"), y Wikimedia devolvió un
homónimo — el crédito "YES Network" delata que es un deportista estadounidense,
no el magistrado. El sistema resolvió por coincidencia de nombre sin verificar
identidad.

## Caso B — dato desactualizado + cuerpo truncado

Nota 217 (`id 3300002`, política): *Hacienda solucionó inversiones irregulares
del INA…*.

1. Imagen: `.../Nogui_Acosta_Jaen_retrato_oficial.jpg` — el usuario indica que
   Nogui Acosta ya no es ministro de Hacienda. Mismo mecanismo que el caso A:
   se usó una foto de persona nombrada aunque el `imagePrompt` pedía un
   escritorio con expedientes y **sin personas**.
2. Cuerpo truncado: `CHAR_LENGTH(body) = 5762` y el texto termina en
   *"el tesorero también aseguró que Hacienda no brindó aut"* — corte a media
   palabra. Sospecha principal: el `maxTokens` del redactor automático quedó
   corto para el nuevo criterio de "misma extensión que el original" (la ronda
   26 subió a 16000 sólo en `manualWriter`, no en `newsroom.ts`).

## Conclusión provisional

Dos problemas independientes:

- **A/B1:** las fotos de personas reales tomadas por coincidencia de nombre no
  son verificables; hay que dejar de usar retratos de personas y respetar el
  prompt de contexto (o exigir verificación de identidad).
- **B2:** el límite de tokens del redactor automático no acompaña la nueva
  extensión, y nada detecta un cuerpo cortado a media frase antes de publicar.

## Fase 1 — lectura de `server/freeImages.ts`

`findFreePhoto(name)`:

1. `generator=search&gsrsearch=<nombre>&gsrlimit=1` en es.wikipedia y luego
   en.wikipedia. **Toma un único resultado, el primero.**
2. `looksLikeSamePerson(query, title)` — sólo compara *tokens de palabras*: el
   nombre más corto debe estar contenido en el más largo con ≥2 coincidencias.
3. `describesAHuman(endpoint, title)` — confirma que el artículo es biografía.
4. Filtro de licencia y crédito.

Por qué falló con "Fernando Cruz": el homónimo estadounidense **es** una
persona (pasa el paso 3) y su título **es** exactamente "Fernando Cruz" (pasa el
paso 2). Ninguno de los dos filtros mira si esa persona tiene algo que ver con
Costa Rica ni con el tema de la nota, y `gsrlimit=1` impide siquiera considerar
al magistrado costarricense, que en Wikipedia es "Fernando Cruz Castro".

Faltan, por tanto: (a) varios candidatos en vez de uno, (b) una prueba de
pertinencia entre la biografía y la nota (país, cargo, tema), y (c) el respeto
del `imagePrompt` cuando éste pide explícitamente "sin personas".

## Fase 1 — `renderCoverImage` (newsroom.ts:459)

Orden actual: por cada nombre de `draft.people` (hasta 3) llama `findFreePhoto`
y **la primera foto que vuelva gana**, sin comparar con el resto de la nota. El
`imagePrompt` (que pedía fachada sin personas) sólo se usa en el paso 2, cuando
no hubo foto. Es decir, el retrato siempre pisa al prompt.

`maxTokens` del redactor automático ya está en 16000 (newsroom.ts:417), igual
que el manual — la nota 217 tiene 5762 caracteres, muy por debajo de ese techo,
así que el corte **no** es por límite de tokens del modelo. Hay que buscar el
truncamiento en otro lado: `sanitizeBody`, el largo de la columna, o el propio
modelo cerrando mal el JSON.

### Causa raíz del corte: CONFIRMADA

Reproducido contra la fuente real
(`semanariouniversidad.com/pais/hacienda-resolvio-inversiones-irregulares-...`):

```
len: 6000
FIN: "...el tesorero también aseguró que Hacienda no brindó aut"
```

El material que el enriquecedor entrega al redactor termina **exactamente** en
la misma frase cortada que el cuerpo publicado. La culpa es mía, de la ronda 26:
`ARTICLE_TEXT_LIMIT = 6000` recorta con `.slice(0, 6000)` a media palabra, y el
nuevo criterio de "sigue el original hasta el final" hizo que el modelo copiara
fielmente el corte en vez de cerrar la nota.

Correcciones necesarias:

1. Subir el tope y, sobre todo, **cortar en frontera de párrafo/oración**, nunca
   a media palabra.
2. Avisar en el prompt cuando el material viene recortado, para que el modelo
   cierre la nota en lugar de imitar el corte.
3. Detectar el cuerpo terminado a media frase antes de publicar y retener la
   nota en revisión.

## Fase 2 — corrección del buscador de fotos: verificada

Cambios en `server/freeImages.ts`:

- `gsrlimit` de 1 a 5 y se recorren los candidatos en vez de tomar el primero.
- `findFreePhoto(name, { storyText })`: el contexto es obligatorio; sin él no
  se devuelve retrato.
- Nuevas piezas comprobables: `fetchLead`, `leadDescribesAHuman`,
  `contextTerms`, `leadMatchesStory` (≥2 palabras significativas compartidas
  entre la biografía y la nota), con lista de stopwords.
- El **nombre buscado se excluye** del cómputo: sin eso, "Fernando Cruz" +
  "Cruz" bastaban y un escultor español pasaba la prueba.

En `server/newsroom.ts`: `promptExcludesPeople` — si el `imagePrompt` dice
"no people / sin personas / no faces…", se salta la vía del retrato y se ilustra
el contexto, que es lo que el redactor pidió.

Prueba contra Wikipedia en vivo:

| búsqueda | antes | ahora |
|---|---|---|
| "Fernando Cruz" (nota del magistrado) | homónimo de YES Network | **Fernando Cruz Castro**, crédito de la Sala Constitucional |
| "Fernando Cruz Castro" | — | Fernando Cruz Castro |
| "Rodrigo Chaves" | — | Rodrigo Chaves |

## Fase 3 — corte del material

`ARTICLE_TEXT_LIMIT` 6000 → 14000 y nuevo `trimAtBoundary` (párrafo → oración →
palabra, con piso del 60% del presupuesto). Con la fuente real el material pasó
de 6000 cortados a media palabra a 8890 terminando en frase completa.

`bodyLooksTruncated` en newsroom retiene en revisión cualquier nota cuyo cuerpo
no cierre con puntuación terminal, y el prompt avisa cuando el material viene
recortado.

### Hallazgo adicional: carril de "notas relacionadas"

Al inspeccionar los 39 párrafos extraídos, el artículo real termina en el [25]
("UNIVERSIDAD también preguntó al funcionario…"). Del [26] al [38] son **otras
notas del sitio** (el propio titular del magistrado Cruz, "Captura del Diablo",
salarios públicos, Ngäbe-Buglé…) más un pie de foto del campus. Ese carril entra
como si fuera parte del cuerpo, así que el redactor puede mezclar hechos de
varias notas en una sola. Falta cortar el material donde termina el artículo.

### Intento 1 de `dropRelatedRail`: demasiado agresivo

La detección por "líneas sin puntuación final" corta de más: en crhoy.com los
**subtítulos internos** de la nota ("Arreglo de pago: $7 millones el primer
tracto") tampoco llevan punto, así que el recorrido hacia atrás se llevó 37 de
43 líneas y dejó la nota en 6 párrafos. Los subtítulos intercalados son parte
del artículo; el carril, en cambio, es una **secuencia contigua al final**.

Criterio correcto: exigir que la cola sea *mayoritariamente* titulares (una
prosa larga entre ellos rompe el patrón) y que el corte deje al menos la mitad
del texto; si no, no se corta nada.

### Solución final de `dropRelatedRail`

Tres reglas combinadas, en orden:

1. Marcador explícito del carril (`Noticias relacionadas`, `Lo más leído`,
   `OPINIÓN …`, `(Fotos) …`, `Active su membresía`) situado más allá de las
   primeras 6 líneas; desde ahí se camina **hacia atrás** sobre titulares
   consecutivos, porque el bloque de opinión suele venir precedido de tres o
   cuatro titulares planos.
2. Recorte de titulares finales, saltando el mobiliario del sitio (promos,
   copyright) que se intercala entre ellos.
3. Corte por densidad en la segunda mitad: ≥3 titulares y ≥50% de la cola.

`isHeadline` acepta como titular una línea corta que termina en abreviatura
("…exfiscal de EE. UU."), que antes pasaba por prosa.

Verificado con seis notas reales: todas terminan ahora en la última línea de
prosa del artículo, no en titulares ajenos.

## Fase 4 — reparación de las notas publicadas

Estado en base de datos:

| id | nº | imagen actual | cuerpo |
|---|---|---|---|
| 3300002 | 217 | Wikimedia `Nogui_Ac…` (retrato) | 5936 car., termina en "…no brindó aut" |
| 3300003 | 218 | Wikimedia `Fernando…` (homónimo) | 6007 car., cierra bien, pero arrastra "(Foto: Kattia Alvarado)" del original |

Acciones:

1. **218**: reemplazar la foto por el retrato correcto de Fernando Cruz Castro,
   que el buscador corregido ya resuelve, con su crédito y licencia.
2. **217**: la imagen debe pasar a artwork de contexto (el `imagePrompt` pedía
   escritorio con expedientes, sin personas) y el cuerpo debe volver a redactarse
   desde la fuente completa, ahora sin corte.
3. Quitar del cuerpo el pie de foto del medio original ("(Foto: …)"), que no
   corresponde a nuestra imagen.

### Estado tras el primer paso

218: foto reemplazada por **Fernando Cruz Castro** (crédito de la Sala
Constitucional, CC BY-SA 4.0). `sanitizeBody` quitó el "(Foto: Kattia Alvarado)"
pero el cuerpo termina así:

```
…aunque no me parece que sea así.

Rodrigo Chaves y Laura Fernández el lunes en un acto político para denunciar a
cuatro magistrados de la Sala Constitucional.

La
```

Es decir: quedó un **pie de foto sin su paréntesis** (párrafo huérfano que
describe una imagen del original) y una línea final "La" cortada. Las dos notas
necesitan reescritura del cuerpo desde la fuente, no solo limpieza.

### Reescritura: el carril sigue entrando en estas dos URLs

Ambas reescrituras salieron marcadas como truncadas por `bodyLooksTruncated`, y
el final delata la causa:

- 217 (8505 car. de material): termina en *"…ya hay varios países que lo hacen"*,
  un fragmento de **otra nota** sobre embargos preventivos.
- 218 (13933 car.): termina en *"Amarga cosecha: denuncian explotación laboral de
  indígenas Ngäbe-Buglé…"*, que es un **titular del carril** de
  semanariouniversidad.

`dropRelatedRail` funciona en las notas de crhoy y sinart, pero no en estas dos:
en semanariouniversidad el carril mezcla titulares con entradillas largas
(prosa con punto final), así que ni el recorte de cola ni el criterio de densidad
del 50% lo alcanzan. Hay que reforzar la detección para el caso de pares
titular+entradilla.
