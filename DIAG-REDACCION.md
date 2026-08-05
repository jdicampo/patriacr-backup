# Pedido: las notas salen muy escuetas y muy distintas del original

El editor quiere que la nota **siga muy de cerca la nota original**, cambiando
solo ligeramente el fraseo, no reescribiéndola desde cero ni recortándola.

## Estado actual (lo que causa el problema)

Dos redactores comparten el mismo criterio, y ambos empujan al modelo en la
dirección contraria a lo que se pide:

- `server/newsroom.ts` (automático, modelo `NEWSROOM_MODEL`, `maxTokens: 16000`)
  - Esquema `DRAFT_SCHEMA`, campo `body` (línea ~120): "Cuerpo de la nota en
    markdown, **4 a 6 parrafos**, redactado con palabras propias."
  - `description`: "de 220 a 320 caracteres".
  - `buildSystemPrompt()` (líneas ~183-186) incluye:
    * "REGLA CRITICA DE ORIGINALIDAD: nunca copias ni **parafraseas de cerca**
      el texto de otro medio."
    * "los **reescribes por completo** con estructura, orden y vocabulario
      propios"
    * "**Cambias el angulo de entrada**, reorganizas la informacion y aportas
      contexto adicional para que la nota sea un texto nuevo."
  - `buildUserPrompt()` (línea ~264): "no reproduzcas el fraseo de la fuente
    original, **reescribe la informacion desde cero**."
- `server/manualWriter.ts` (línea ~72): "Cuerpo en markdown, **4 a 6 parrafos**,
  **reescrito por completo**." `maxTokens: 8000`.

La otra mitad del problema: la extensión no depende solo del prompt. El material
que recibe el modelo son **titulares y resúmenes** de los feeds
(`buildUserPrompt` recorta `item.summary` a **400 caracteres**, línea ~245). Con
solo 400 caracteres de insumo el modelo no puede producir una nota larga y
parecida al original: la infla o la deja escueta. `server/sourceIngest.ts` sí
lee el texto completo de una fuente; hay que ver si el camino automático lo usa.

## Lo que hay que cambiar

1. Dar la vuelta al criterio: seguir la estructura y el orden del original,
   cambiar el fraseo lo suficiente para no copiar, conservar todos los datos.
2. Subir la extensión y atarla al largo del original, no a un rango fijo.
3. Asegurar que el redactor reciba el **texto completo** de la nota fuente, no
   un resumen de 400 caracteres.
4. Mantener intactas las reglas que sí sirven: sin enlaces ni dominios en el
   cuerpo, sin declaraciones inventadas, atribución en `sourceName`.

## Nota de precaución

Copiar casi literalmente el texto de otro medio es riesgo de derechos de autor.
El objetivo es una reescritura fiel y completa (mismos hechos, mismo orden,
redacción propia), no una copia.

## Mapa verificado del flujo (revisado a fondo)

### Flujo manual (el que usa el editor con un enlace)
`routers/crearNoticia.ts` → `ingestSource()` (sourceIngest.ts) → `writeManualDraft()`
(manualWriter.ts).

Tres puntos de pérdida de material, en cadena:
1. `briefFromText()` (línea ~378): `page.text.slice(0, 12000)` — la página entra
   casi completa, esto está bien.
2. `BRIEF_SCHEMA.facts` (línea ~207): pide un "**relato en prosa de los
   hechos**". Es decir, el extractor ya **resume** y descarta la redacción
   original: cuando el material llega al redactor, la nota original ya se perdió
   y quedó un pliego de datos. De ahí que la nota final "no se parezca".
3. `buildUser()` en manualWriter (línea ~152): `brief.facts.slice(0, 12000)`, no
   recorta de más. El problema es lo que ya viene resumido.

### Flujo automático (rondas por RSS)
`newsFeeds.ts` → `generateDraftsForSection()` (newsroom.ts). El material son
titulares + `item.summary.slice(0, 400)`. Aquí ni siquiera se lee la página de la
fuente, así que no existe "nota original" que seguir: 400 caracteres no dan para
una nota extensa y fiel. Este flujo necesita leer el artículo completo (reutilizar
`fetchPage`/`briefFromText` de sourceIngest) para poder cumplir el pedido.

### Límites de longitud que además aprietan
- `manualWriter`: `maxTokens: 8000`; `MIN_DRAFT_BODY = 300` (piso, no techo).
- `newsroom`: `maxTokens: 16000`.
- Ambos esquemas: `body` "4 a 6 parrafos"; `description` "220 a 320 caracteres".

## Plan de cambio

1. **Extractor**: que `facts` conserve el desarrollo completo de la nota
   original (todos los párrafos, datos, citas textuales y su orden), no un
   resumen.
2. **Redactores**: cambiar el criterio de "reescribe por completo / cambia el
   ángulo" por "conserva la estructura, el orden y la extensión del original;
   cambia el fraseo lo justo para que sea texto propio".
3. **Extensión**: atarla al largo del original en lugar de "4 a 6 párrafos", y
   subir `maxTokens` para que quepa.
4. **Flujo automático**: leer el artículo completo del enlace del feed antes de
   redactar, para que también tenga un original al que ceñirse.
5. Mantener: sin enlaces ni dominios en el cuerpo, sin hechos ni declaraciones
   inventadas, atribución solo en `sourceName`.
